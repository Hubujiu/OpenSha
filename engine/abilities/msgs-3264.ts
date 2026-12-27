import type { Effect, Game, Use } from "../model.ts";
import { isBlack } from "../cards.ts";
import { canDuel, extraSlash, responses, slashBudget, threatens } from "../rules.ts";
import { permissions } from "../ruleset/permissions.ts";
import { answer } from "../responses.ts";
import { commit } from "../use.ts";
import { def } from "../zones.ts";
import { forbidden, printed } from "./filters.ts";
import { muted } from "./loadout.ts";
import { owned } from "./jobs.ts";

export const brothers = {
  versionKey:"msgs-3264-classic", skillIds:["sk-4757"], derived:["sk-4758","sk-4759"],
} as const;
const [fuhun]=brothers.skillIds;
const [wusheng,paoxiao]=brothers.derived;
type Form = typeof fuhun | typeof wusheng | "printed";
type Hit = Extract<Effect,{kind:"afterDamage"}>;

// The host supplies a private state per owner and a fresh phase ID even for
// another play phase in the same turn. No borrowed legacy-name bindings.
export type BrothersState = {
  actor:number; versionKey:string; grantTurn?:number;
  lastSlash?:{turn:number;phase:number};
  pending?:{turn:number;phase:number;seq:number;cards:number[]};
};

function live(g:Game,s:BrothersState){
  const p=g.players[s.actor];
  return s.versionKey===brothers.versionKey && g.result===null && p?.life==="alive" &&
    !p.concealed && !muted(p);
}

export function derived(g:Game,s:BrothersState,id:string){
  return live(g,s) && s.grantTurn===g.turn.number &&
    (id===paoxiao || id===wusheng && !g.players[s.actor].pressure);
}

export function slashBenefits(g:Game,s:BrothersState,phase:number,diamond:boolean){
  const unlimited=derived(g,s,paoxiao);
  const again=unlimited && g.turn.phase==="play" && g.turn.seat===s.actor &&
    s.lastSlash?.turn===g.turn.number && s.lastSlash.phase===phase;
  return {unlimited,unranged:again || diamond && derived(g,s,wusheng)};
}

// Invoke on the authenticated player's accepted command, inside the normal
// transition transaction. A null choice is a private cancelled selection.
export function brothersSlash(g:Game,s:BrothersState,phase:number,at:number,
    form:Form,cards:readonly number[]|null,target:number|null){
  const p=g.players[s.actor],q=g.prompt;
  if(!live(g,s)||at!==g.revision||q?.actor!==s.actor||!cards?.length||
      new Set(cards).size!==cards.length)return false;
  const card=cards[0],actor=s.actor;
  if(form===fuhun){
    if(p.pressure||cards.length!==2||!cards.every(c=>p.hand.includes(c)))return false;
  }else if(form===wusheng){
    if(!derived(g,s,wusheng)||cards.length!==1||!owned(p).includes(card)||isBlack(printed(g,p,card)))return false;
  }else if(form!=="printed"||cards.length!==1||!p.hand.includes(card))return false;
  const use:Use={actor,card,target};
  if(form!== "printed")use.as="杀";
  if(form===fuhun)use.materials=cards.slice();
  const face=def(g,use);
  if(face.effect.kind!=="attack"||face.effect.aim!=="other"||
      g.turn.lockedHand===actor&&cards.some(c=>p.hand.includes(c)))return false;
  if(q.kind!=="play"){
    if(target!==null||!(q.kind==="duel"||q.kind==="assist"||q.kind==="borrow"))return false;
    const [reply]=responses(g,q,[{card,as:use.as,materials:use.materials}]);
    if(reply?.type!=="respond")return false;
    g.prompt=null;
    answer(g,q,reply);
    return true;
  }
  if(target===null||actor===target||!g.players[target]||!canDuel(g.players[target])||
      g.turn.phase!=="play"||g.turn.seat!==actor||g.turn.flags.includes("天义败")||
      forbidden(g,p,g.players[target],face,cards))return false;
  const permit=permissions(g,actor);
  if(permit&&!permit("use",face,use))return false;
  const price=use.materials??card,budget=slashBudget(g,p,price);
  const bonus=slashBenefits(g,s,phase,cards.length===1&&printed(g,p,card).suit==="♦");
  if(!bonus.unranged&&!threatens(g,p,target,price))return false;
  if(!bonus.unlimited&&!budget.unlimited&&g.turn.attacks>=budget.limit&&
      !extraSlash(g,p,face,target,price))return false;
  g.prompt=null;
  commit(g,use,true,actor,!bonus.unlimited);
  s.lastSlash={turn:g.turn.number,phase};
  if(form===fuhun)s.pending={...s.lastSlash,seq:g.sequence,cards:cards.slice()};
  return true;
}

// Pass the original play event sequence and only a committed afterDamage
// continuation. A dodge, absorbed hit or unrelated two-card conversion fails.
export function inherit(g:Game,s:BrothersState,phase:number,seq:number,hit:Hit){
  const r=s.pending;
  if(!live(g,s)||!r||r.turn!==g.turn.number||r.phase!==phase||r.seq!==seq||
      g.turn.phase!=="play"||g.turn.seat!==s.actor||hit.amount<=0||hit.source!==s.actor||
      hit.card!==r.cards[0]||hit.materials?.length!==2||!hit.materials.every((c,i)=>c===r.cards[i]))return false;
  delete s.pending;
  s.grantTurn=g.turn.number;
  return true;
}

export function settleBrothers(s:BrothersState,seq:number){
  if(s.pending?.seq===seq)delete s.pending;
}
