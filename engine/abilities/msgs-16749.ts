// Preview only. 16749@37715 and 16759@38715 agree. The host owns this
// continuation; never include it in a public event, prompt or Perspective.
import type {Effect,Game} from "../model.ts";
import {processCard} from "../movement.ts";
import {answer} from "../responses.ts";
import {canDuel,has,responses} from "../rules.ts";
import {allowed} from "../ruleset/permissions.ts";
import {commit} from "../use.ts";
import {detach,draw,emit,settle} from "../zones.ts";
import {printed} from "./filters.ts";
import {announce} from "./jobs.ts";
import {wonClash} from "./seizure.ts";

export const yiLiuBei={versionKey:"msgs-16749-classic",skillIds:["sk-16759"]} as const;
type Window={turn:number;phase:"prepare"|"end"};
type Contest=Window & {
  target:number;duel:number;mine?:number;theirs?:number;
  depth?:number;left?:[number,number];offer?:{seq:number;actor:number};
};
export type ChangeState={
  versionKey:string;owner:number;last?:Window;pending?:Contest;
};
const same=(g:Game,w:Window)=>g.turn.number===w.turn && g.turn.phase===w.phase;
const current=(g:Game,s:ChangeState)=>s.versionKey===yiLiuBei.versionKey &&
  g.turn.seat===s.owner && s.pending && same(g,s.pending) ? s.pending : undefined;

// Null refuses the phase offer. Only the dispatcher may issue a fresh window.
export function change(g:Game,s:ChangeState,seq:number,target:number|null){
  const p=g.players[s.owner],{phase,number:turn}=g.turn;
  if(s.versionKey!==yiLiuBei.versionKey || g.turn.seat!==s.owner || g.result ||
    p?.life!=="alive" || p.concealed || p.silenced || g.prompt || seq!==g.sequence ||
    (phase!=="prepare" && phase!=="end") || g.turn.skipped.includes(phase) ||
    s.pending || (s.last && same(g,s.last)))return false;
  if(target===null){s.last={phase,turn};return false}
  const t=g.players[target],duel=g.scenario.cards.findIndex(c=>c.name==="决斗");
  if(!t || t===p || t.life!=="alive" || !t.hand.length || has(t,"谦节") ||
    duel<0 || !allowed(g,p.seat,"@canUse",g.scenario.cards[duel]) ||
    (!p.hand.length && !g.drawPile.length && !g.discardPile.length))return false;
  s.last={phase,turn};
  announce(g,p.seat,"乘变");
  draw(g,p,1);
  s.pending={phase,turn,target,duel};
  return true;
}

// The initiator chooses first. The first submission changes neither hand size nor
// event sequence. Both cards enter processing face down before the duel.
export function seal(g:Game,s:ChangeState,seq:number,actor:number,card:number){
  const c=current(g,s);
  if(!c || g.result || g.prompt || c.theirs!==undefined || seq!==g.sequence ||
     actor!==(c.mine===undefined?s.owner:c.target))return false;
  const p=g.players[s.owner],t=g.players[c.target];
  if(p.life!=="alive" || t.life!=="alive" || !g.players[actor].hand.includes(card))return false;
  if(c.mine===undefined){c.mine=card;return true}
  if(!p.hand.includes(c.mine))return false;
  c.theirs=card;
  processCard(g,c.mine,detach(g,p,c.mine));
  processCard(g,card,detach(g,t,card));
  return true;
}

// After any loss triggers, snapshot the two quotas once. The card index is
// the public catalog face, never either player's secret choice as payment.
export function launchChange(g:Game,s:ChangeState){
  const c=current(g,s);
  if(!c || g.result || g.prompt || c.theirs===undefined || c.depth!==undefined)return false;
  const p=g.players[s.owner],t=g.players[c.target];
  c.depth=g.stack.length;
  if(p.life!=="alive" || !canDuel(t) || !allowed(g,s.owner,"@canUse",g.scenario.cards[c.duel]))
    return false;
  c.left=[Math.floor(p.hand.length/2),Math.floor(t.hand.length/2)];
  commit(g,{actor:s.owner,target:c.target,card:c.duel,as:"决斗",materials:[]},false);
  return true;
}

type Duel=Extract<Effect,{kind:"duel"}>;
// Call only on this virtual use's own duel steps, before ordinary ask()
// would auto-pass for lack of a printed Slash. Invasions never qualify.
export function offerChange(g:Game,s:ChangeState,e:Duel){
  const c=current(g,s);
  if(!c?.left || g.result || g.prompt || e.invasion || e.card!==c.duel ||
     !((e.target===s.owner && e.source===c.target) || (e.target===c.target && e.source===s.owner)) ||
     g.players[e.target].life!=="alive" || !c.left[e.target===s.owner?0:1])return false;
  const q={kind:"duel" as const,actor:e.target,source:e.source,needed:e.needed,card:e.card};
  if(!responses(g,q,g.players[e.target].hand.map(card=>({card,as:"杀"}))).length)return false;
  c.offer={seq:g.sequence,actor:e.target};
  g.prompt=q;
  return true;
}

// A normal printed Slash and a pass stay on the ordinary response path.
// This private branch is the only one to debit a conversion.
export function slashChange(g:Game,s:ChangeState,seq:number,actor:number,card:number){
  const c=current(g,s),q=g.prompt;
  if(!c?.left || c.offer?.seq!==seq || c.offer.actor!==actor ||
    g.result || seq!==g.sequence || q?.kind!=="duel" || q.invasion ||
    q.card!==c.duel || q.actor!==actor || !((actor===s.owner && q.source===c.target) ||
    (actor===c.target && q.source===s.owner)) || !g.players[actor].hand.includes(card))return false;
  const side=actor===s.owner?0:1;
  if(c.left[side]<=0)return false;
  const [reply]=responses(g,q,[{card,as:"杀"}]);
  if(reply?.type!=="respond")return false;
  delete c.offer;
  c.left[side]--;
  g.prompt=null;
  answer(g,q,reply);
  return true;
}

export function changeRank(rank:number,round:number){
  return rank+Math.min(4,round);
}

// Resume at the original stack boundary, including a countered duel. Neither
// scoring nor public reveal occurs until all duel and damage windows close.
export function revealChange(g:Game,s:ChangeState){
  const c=current(g,s);
  if(!c || g.prompt || c.depth!==g.stack.length || c.mine===undefined || c.theirs===undefined ||
    !g.resolving.includes(c.mine) || !g.resolving.includes(c.theirs))return;
  const p=g.players[s.owner],t=g.players[c.target];
  const a=changeRank(printed(g,p,c.mine).rank,g.turn.round),b=printed(g,t,c.theirs).rank;
  delete s.pending;
  emit(g,{type:"reveal",actor:s.owner,card:c.mine});
  emit(g,{type:"reveal",actor:t.seat,card:c.theirs});
  settle(g,c.mine);settle(g,c.theirs);
  if(a===b)return "tie";
  const winner=a>b?p:t;
  wonClash(g,winner.seat,winner===p?t.seat:p.seat,[c.mine,c.theirs]);
  if(winner.life==="alive" && winner.hand.length<winner.maxHp && !g.result)
    draw(g,winner,winner.maxHp-winner.hand.length);
  return winner===p?"owner-win":"target-win";
}
