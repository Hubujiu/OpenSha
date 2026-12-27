import type { Suit } from "../cards.ts";
import type { Game, Use, Effect } from "../model.ts";
import { canDuel, threatens } from "../rules.ts";
import { allowed } from "../ruleset/permissions.ts";
import { def, randomIndex } from "../zones.ts";
import { forbidden } from "./filters.ts";
import { discardOne, drawN, loseOne } from "./jobs.ts";
import { muted } from "./loadout.ts";

// BWIKI 3627@36808, 3628@41381, 3629@41383, 3650@41393 (旧协力).
// Current text: partner's turn end, not end phase or the test-server pip rule.
export const versionKey="msgs-3627-classic";
export const zhangfei={paoxiao:versionKey+"/sk-3628",xieji:versionKey+"/sk-3629"} as const;
const printed={kind:"skill",versionKey,sourceId:"printed"} as const;
export const addresses={
  roar:{...printed,skillId:"sk-3628",branchId:"roar"},
  cooperate:{...printed,skillId:"sk-3629",branchId:"cooperate"},
  strike:{...printed,skillId:"sk-3629",branchId:"strike"},
} as const;

// E1/E2 supply authenticated source, hook serial and phase instance. Persist
// this private record with the host replay cursor. Only publish returned
// addresses after committing the corresponding public choice/target event.
type Hook={key:string;owner:number;seq:number};
type Goal="同仇"|"并进"|"疏财"|"勠力";
type Pact={partner:number;goal:Goal;total:number;suits:Suit[]};
type Debt={id:number;targets:number[];discard:boolean};
export type FeiState={
  owner:number;last:number;asked?:number;pact?:Pact;strike?:number;
  phase?:number;turn?:number;blocked:number[];debts:Debt[];
};
export function startFei(owner:number):FeiState{
  return {owner,last:-1,blocked:[],debts:[]};
}
function fresh(s:FeiState,h:Hook,key:string){
  return h.owner===s.owner && h.key===key && Number.isSafeInteger(h.seq) && h.seq>s.last;
}
function active(g:Game,owner:number,name:string){
  const p=g.players[owner];
  return g.result===null && p?.life==="alive" && !muted(p) && !p.concealed &&
    p.withheld!==name && !(name==="协击" && p.pressure);
}

// Call for a slash only. Native slashBudget already recognizes 咆哮.
export function slashRights(g:Game,s:FeiState,key:string,cost:readonly number[]=[]){
  const unlimited=key===zhangfei.paoxiao && active(g,s.owner,"咆哮");
  const weapon=g.players[s.owner]?.equipment.weapon;
  return {unlimited,noDistance:unlimited && weapon!=null && !cost.includes(weapon)};
}
export function suppresses(g:Game,s:FeiState,target:number,locked:boolean){
  return !locked && s.turn===g.turn.number && s.blocked.includes(target);
}

// Once per committed slash, before dispatching its individual targets.
// Record the first use even if the skill is disabled during that use.
export function designate(g:Game,s:FeiState,h:Hook,phase:number,u:Use){
  if(!fresh(s,h,zhangfei.paoxiao) || u.actor!==s.owner || g.turn.seat!==s.owner ||
    g.turn.phase!=="play" || g.turn.skipped.includes("play") || u.target==null)return;
  const face=def(g,u).effect,targets=[u.target,...u.extra??[]];
  if(face.kind!=="attack" || face.aim!=="other" || new Set(targets).size!==targets.length ||
    targets.some(t=>t===s.owner || g.players[t]?.life!=="alive"))return;
  const repeat=s.phase===phase && s.turn===g.turn.number;
  if(s.turn!==g.turn.number)s.blocked=[];
  s.phase=phase;
  s.turn=g.turn.number;
  s.last=h.seq;
  if(!repeat || !active(g,s.owner,"咆哮"))return {use:u};
  s.blocked=[...new Set([...s.blocked,...targets])];
  s.debts.push({id:h.seq,targets,discard:false});
  return {use:{...u,unanswerable:true,bonus:(u.bonus??0)+1},address:addresses.roar};
}

// On completion of this particular use report only deaths credited to it.
// Settle one loss at a time. Rescue may change the hand before the discard.
export function settleRoar(g:Game,s:FeiState,h:Hook,id:number,killed:number[]){
  const d=s.debts.find(x=>x.id===id);
  if(!fresh(s,h,zhangfei.paoxiao) || !d || d.discard || !d.targets.length)return;
  s.last=h.seq;
  d.targets=d.targets.filter(t=>!killed.includes(t) || g.players[t].life!=="dead");
  if(!d.targets.length || g.players[s.owner].life==="dead"){
    s.debts=s.debts.filter(x=>x!==d);
    return [];
  }
  d.targets.shift();
  d.discard=true;
  return [loseOne(s.owner)];
}

// Run in the authoritative transaction. Use the game's seeded RNG and
// fresh hand, never a public menu or a precomputed array of private IDs.
export function afterLoss(g:Game,s:FeiState,h:Hook,id:number){
  const d=s.debts.find(x=>x.id===id);
  if(!fresh(s,h,zhangfei.paoxiao) || !d?.discard)return;
  s.last=h.seq;
  d.discard=false;
  const p=g.players[s.owner];
  if(!d.targets.length || p.life==="dead")s.debts=s.debts.filter(x=>x!==d);
  if(p.life==="dead" || !p.hand.length)return [];
  return [discardOne(s.owner,p.hand[randomIndex(g,p.hand.length)])];
}

export function cooperate(g:Game,s:FeiState,h:Hook,choice:{partner:number;goal:Goal}|null){
  if(!fresh(s,h,zhangfei.xieji) || g.turn.seat!==s.owner || !active(g,s.owner,"协击") ||
    g.turn.phase!=="prepare" || g.turn.skipped.includes("prepare") || s.asked===g.turn.number || s.pact)return;
  if(choice && (choice.partner===s.owner || g.players[choice.partner]?.life!=="alive" ||
    !["同仇","并进","疏财","勠力"].includes(choice.goal)))return;
  s.asked=g.turn.number;
  s.last=h.seq;
  if(!choice)return {};
  s.pact={partner:choice.partner,goal:choice.goal,total:0,suits:[]};
  return {address:addresses.cooperate};
}
// Lifecycle guard: release a pact if its partner cannot take a turn.
// No reward on a death notice. Do not fire this at the dying window.
export function expirePact(g:Game,s:FeiState,h:Hook){
  if(!fresh(s,h,zhangfei.xieji) || !s.pact ||
    g.players[s.owner].life!=="dead" && g.players[s.pact.partner].life!=="dead")return;
  s.last=h.seq;
  delete s.pact;
}

type Fact={actor:number} & ({kind:"damage"|"draw";amount:number} |
  {kind:"discard"|"use"|"playOut";suit:Suit|null});

// Feed damage dealt (actor = source), genuine draws, discards and final
// effective suits. Gains, transfers and suitless virtual cards give no credit.
export function progress(s:FeiState,h:Hook,e:Fact){
  const p=s.pact;
  if(!fresh(s,h,zhangfei.xieji) || !p || e.actor!==s.owner && e.actor!==p.partner)return;
  s.last=h.seq;
  if("amount" in e){
    if(Number.isSafeInteger(e.amount) && e.amount>0 &&
      p.goal===(e.kind==="damage"?"同仇":"并进"))p.total+=e.amount;
  }else if(e.suit && !p.suits.includes(e.suit) &&
    p.goal===(e.kind==="discard"?"疏财":"勠力"))p.suits.push(e.suit);
}
export function success(s:FeiState){
  const p=s.pact;
  return !!p && (p.goal==="同仇"?p.total>=4:p.goal==="并进"?p.total>=8:p.suits.length===4);
}

// Host calls at turn close (including a skipped end phase). Empty selection
// consumes the opportunity. Invalid requests never consume it.
export function finishPact(g:Game,s:FeiState,h:Hook,point:"turnEnd"|"endPhase",targets:number[]){
  const pact=s.pact,actor=s.owner,p=g.players[actor];
  if(!fresh(s,h,zhangfei.xieji) || point!=="turnEnd" || !pact || g.turn.seat!==pact.partner)return;
  const card=g.scenario.cards.findIndex(c=>c.name==="杀");
  if(targets.length && (g.players[pact.partner].life==="dead" || !success(s) || !active(g,actor,"协击") || card<0 ||
    !allowed(g,actor,"@canUse",g.scenario.cards[card]) ||
    targets.length>3 || new Set(targets).size!==targets.length ||
    targets.some(t=>t===actor || !g.players[t] || !canDuel(g.players[t]) ||
      forbidden(g,p,g.players[t],g.scenario.cards[card],[]) ||
      !(slashRights(g,s,zhangfei.paoxiao).noDistance || threatens(g,p,t)))))return;
  s.last=h.seq;
  delete s.pact;
  const steps:Effect[]=[];
  if(!targets.length)return {steps};
  s.strike=h.seq;
  steps.push({kind:"launch",use:{actor,card,as:"杀",target:targets[0],extra:targets.slice(1),materials:[]}});
  return {steps,address:addresses.strike};
}

// Correlate to the committed launch, never to an unrelated slash or damage.
// Draw immediately for each actual damage event, including multiple targets.
export function strikeEvent(s:FeiState,h:Hook,id:number,event:{source:number|null;amount:number}|"closed"){
  if(!fresh(s,h,zhangfei.xieji) || id!==s.strike)return;
  s.last=h.seq;
  if(event==="closed")delete s.strike;
  else if(event.source===s.owner && Number.isSafeInteger(event.amount) && event.amount>0)
    return [drawN(s.owner,event.amount)];
  return [];
}
