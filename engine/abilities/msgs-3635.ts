import type { Suit } from "../cards.ts";
import type { Action, Game } from "../model.ts";
import { declarations, sameAction } from "../rules.ts";
import { def } from "../zones.ts";
import { forcedStrike } from "./filters.ts";
import { drawN } from "./jobs.ts";
import { muted } from "./loadout.ts";

// BWIKI 3635@35071, 3636@43506, 3637@43377, 3650@41393.
// Current classic 协力, no test-server reveal pool or permanent changes.
export const versionKey="msgs-3635-classic";
export const zhaoyun={longdan:versionKey+"/sk-3636",jizhu:versionKey+"/sk-3637"} as const;
const printed={kind:"skill",versionKey,sourceId:"printed"} as const;
export const addresses={
  convert:{...printed,skillId:"sk-3636",branchId:"convert"},
  cooperate:{...printed,skillId:"sk-3637",branchId:"cooperate"},
  upgrade:{...printed,skillId:"sk-3637",branchId:"upgrade"},
} as const;

// Authenticated E1 seat, E2 key and increasing host hook serial. Save the
// private state with the game. Only committed public addresses go to E3.
type Hook={owner:number;key:string;seq:number};
type Goal="同仇"|"并进"|"疏财"|"勠力";
type Choice={partner:number;goal:Goal};
type Pact=Choice & {opened:number;total:number;suits:Suit[]};
export type YunState={
  owner:number;charge:number;last:number;pending:number[];
  spentAt?:number;chargedTurn?:number;asked?:number;pact?:Pact;upgradedAt?:number;
};
export function startYun(owner:number):YunState{
  return {owner,charge:1,last:-1,pending:[]};
}
export function yunView(s:YunState,viewer:number){
  const upgraded=s.upgradedAt!==undefined;
  return viewer===s.owner?{upgraded,charge:s.charge}:{upgraded};
}
function fresh(s:YunState,h:Hook,key:string){
  return s.owner===h.owner && h.key===key && Number.isSafeInteger(h.seq) && h.seq>s.last;
}
function active(g:Game,s:YunState,name:string){
  const p=g.players[s.owner];
  return g.result===null && !!p && p.life!=="dead" && !muted(p) &&
    !p.concealed && !p.pressure && p.withheld!==name;
}

export function recharge(g:Game,s:YunState,h:Hook,point:"turnEnd"|"endPhase"){
  if(!fresh(s,h,zhaoyun.longdan) || point!=="turnEnd" || s.chargedTurn===g.turn.number)return;
  s.chargedTurn=g.turn.number;
  s.last=h.seq;
  if(active(g,s,"龙胆"))s.charge=Math.min(3,s.charge+1);
}

// Replace, rather than append to, the unmetered standard 龙胆 branch.
// declarations reuses ordinary targeting, payment, quota and response gates.
// Return the candidates only to the owner, including during a rescue.
export function longdanOptions(g:Game,s:YunState,viewer:number,key:string):Action[]{
  const q=g.prompt;
  if(viewer!==s.owner || key!==zhaoyun.longdan || !q || q.actor!==s.owner ||
    !active(g,s,"龙胆") || s.charge<1 || s.spentAt===g.revision ||
    q.kind==="draft" || q.kind==="discard" || q.kind==="pick" || q.kind==="counter" ||
    q.kind==="play" && (g.turn.seat!==s.owner || g.turn.phase!=="play"))return [];
  const p=g.players[s.owner],out:Action[]=[];
  for(const card of [...p.hand,...p.storage]){
    const raw=g.scenario.cards[card];
    if(raw.family!=="基本" || g.turn.lockedHand===s.owner && p.hand.includes(card) ||
      g.scenario.training && forcedStrike(g,p,card))continue;
    const slash=raw.effect.kind==="attack" && raw.effect.aim==="other";
    if(s.upgradedAt===undefined && !slash && raw.name!=="闪")continue;
    for(const a of declarations(g,q,card)){
      if((a.type!=="play" && a.type!=="respond") || !a.as || def(g,a).family!=="基本")continue;
      if(s.upgradedAt!==undefined || a.as===(slash?"闪":"杀"))out.push(a);
    }
  }
  return out;
}

// Call on a transactional copy just before native payment and commit the
// returned canonical action in that same transaction. Null declines for free.
// A direct 闪 is a defensive use. Duel/invasion replies and supplies to a
// lord are plays even though all of these share the respond command.
export function convert(g:Game,s:YunState,h:Hook,choice:Action|null){
  if(!choice || !fresh(s,h,zhaoyun.longdan))return;
  const action=longdanOptions(g,s,h.owner,h.key).find(a=>sameAction(a,choice));
  if(!action)return;
  s.last=h.seq;
  s.spentAt=g.revision;
  s.charge--;
  const use=action.type==="play" || g.prompt?.kind==="rescue" ||
    g.prompt?.kind==="borrow" || g.prompt?.kind==="evade";
  if(use)s.pending.push(h.seq);
  return {action,address:addresses.convert,mode:use?"use":"playOut"} as const;
}

// Only a matching host use-completed hook may collect the draw, once.
export function afterLongdan(s:YunState,h:Hook,useId:number){
  const index=s.pending.indexOf(useId);
  if(!fresh(s,h,zhaoyun.longdan) || index<0)return;
  s.last=h.seq;
  s.pending.splice(index,1);
  return drawN(s.owner,1);
}

export function jizhu(g:Game,s:YunState,h:Hook,choice:Choice|null){
  const {seat,phase,number,skipped}=g.turn;
  if(!fresh(s,h,zhaoyun.jizhu) || seat!==s.owner || phase!=="prepare" ||
    skipped.includes("prepare") || s.asked===number || s.pact || !active(g,s,"积著") ||
    g.players[seat].life!=="alive")return;
  if(choice && (choice.partner===seat || g.players[choice.partner]?.life!=="alive" ||
    !["同仇","并进","疏财","勠力"].includes(choice.goal)))return;
  s.asked=number;
  s.last=h.seq;
  if(!choice)return {};
  s.pact={partner:choice.partner,goal:choice.goal,opened:number,total:0,suits:[]};
  return {address:addresses.cooperate};
}

type Fact={actor:number} & ({kind:"damage"|"draw";amount:number} |
  {kind:"discard"|"use"|"playOut";suit:Suit|null});

// Normalize actual damage dealt, cards drawn, discards and effective suits
// at the source. No hand IDs, general gains, or suitless virtual cards.
export function progress(s:YunState,h:Hook,e:Fact){
  const p=s.pact;
  if(!fresh(s,h,zhaoyun.jizhu) || !p || e.actor!==s.owner && e.actor!==p.partner)return;
  s.last=h.seq;
  if("amount" in e){
    if(Number.isSafeInteger(e.amount) && e.amount>0 &&
      p.goal===(e.kind==="damage"?"同仇":"并进"))p.total+=e.amount;
  }else if(e.suit && !p.suits.includes(e.suit) &&
    p.goal===(e.kind==="discard"?"疏财":"勠力"))p.suits.push(e.suit);
}

// The partner's next turn close is distinct from entry to the owner's
// next end phase. A skipped phase supplies no entry hook.
export function jizhuWindow(g:Game,s:YunState,h:Hook,point:"turnEnd"|"endPhase"|"death"){
  if(!fresh(s,h,zhaoyun.jizhu))return;
  const p=s.pact,{number,seat,phase,skipped}=g.turn;
  if(point==="death"){
    if(p && (g.players[p.partner].life==="dead" || g.players[s.owner].life==="dead")){
      s.last=h.seq;
      delete s.pact;
    }
    return;
  }
  if(point==="endPhase"){
    if(s.upgradedAt!==undefined && number>s.upgradedAt && seat===s.owner &&
      phase==="end" && !skipped.includes("end")){
      s.last=h.seq;
      delete s.upgradedAt;
    }
    return;
  }
  if(!p || seat!==p.partner || number<=p.opened)return;
  s.last=h.seq;
  delete s.pact;
  if(!active(g,s,"积著") || g.players[p.partner].life==="dead")return;
  if(p.goal==="同仇"?p.total>=4:p.goal==="并进"?p.total>=8:p.suits.length===4){
    s.upgradedAt=number;
    return {address:addresses.upgrade};
  }
}
