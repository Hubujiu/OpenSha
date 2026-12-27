import {recordSkill,trialStamp,type TrialBinding} from "./h1-04.ts";
import { isBlack } from "../cards.ts";
import type { Game } from "../model.ts";
import { deck,gear,hand,processCard } from "../movement.ts";
import { seatOrder,has } from "../rules.ts";
import { allowed } from "../ruleset/permissions.ts";
import { swapJudge } from "../judge.ts";
import { commit } from "../use.ts";
import { draw,emit,takeTop,trace } from "../zones.ts";
import { eligible,printed,retrialCards } from "./filters.ts";
import { healOne,owned } from "./jobs.ts";
import { muted } from "./loadout.ts";

export const yeCha={
  versionKey:"msgs-16342-classic",skillIds:["sk-16344","sk-16349","sk-16350"],
  mode:"驱鬼逐邪",stage:3,hp:12,maxHp:12,
} as const;

// Issued by the stage dispatcher only after selecting this boss. No matching
// by name, portrait, skill title, or the team to which the actor belongs.
export type NightWatch=TrialBinding & {
  declined?:number;
  consumed?:{revision:number;end:number};
};
function active(g:Game,s:NightWatch,seq:number){
  const p=g.players[s.owner];
  return !!trialStamp(g,s) && s.versionKey===yeCha.versionKey && s.mode===yeCha.mode && s.stage===yeCha.stage &&
    g.result===null && seq===g.sequence && p?.life==="alive" && !p.concealed && !muted(p);
}

function starts(g:Game,s:NightWatch,seq:number,phase:"prepare"|"play"){
  const e=g.events[g.events.length-1];
  return active(g,s,seq) && g.turn.seat===s.owner && g.turn.phase===phase &&
    e?.seq===seq && e.turn===g.turn.number && e.type==="phase" && e.actor===s.owner && e.phase===phase;
}

// sk-16344. Compulsory. No draw IDs are included in the public event.
export function demonPath(g:Game,s:NightWatch,seq:number){
  if(!starts(g,s,seq,"prepare"))return false;
  recordSkill(g,s.owner,yeCha.versionKey,"sk-16344","base");
  draw(g,g.players[s.owner],2);
  return true;
}

// sk-16349. As in 神速, the card ID is an immutable catalog face. It is
// never moved, consumed or treated as a physical payment.
export function demonArrows(g:Game,s:NightWatch,seq:number,accept:boolean){
  if(!starts(g,s,seq,"play") || s.declined===seq || g.players[s.owner].pressure)return;
  const actor=s.owner,card=g.scenario.cards.findIndex(c=>c.name==="万箭齐发");
  const face=g.scenario.cards[card],use={actor,card,target:null,as:"万箭齐发",materials:[]};
  if(!face || !allowed(g,actor,"@canUse",face) ||
      !g.players.some(p=>p.life==="alive" && p.seat!==actor && eligible(g,use,face,p.seat)))return;
  if(!accept){s.declined=seq;return "declined"}
  recordSkill(g,actor,yeCha.versionKey,"sk-16349","base");
  commit(g,use,false);
  return "play";
}

// sk-16350. Call once per complete movement group. "begin" is the private
// transfer cursor saved by the dispatcher before the first move of the group.
// A transfer between two of this seat's own zones is not a loss.
export function lossWindow(g:Game,s:NightWatch,begin:number){
  const owner=s.owner,end=g.transfers.length;
  if(!active(g,s,g.sequence) || g.turn.seat===owner || g.players[owner].pressure ||
     !Number.isSafeInteger(begin) || begin<0 || begin>=end ||
     (s.consumed?.revision===g.revision && begin<s.consumed.end))return;
  const personal=(z:number)=>z===hand(owner) || z===gear(owner);
  const moves=g.transfers.slice(begin);
  const loss=moves.some((m,i)=>personal(m.src) && !personal(m.dst) &&
    !moves.slice(i+1).some(n=>n.id===m.id && personal(n.dst)));
  if(!loss)return;
  return {stamp:trialStamp(g,s),versionKey:s.versionKey,owner,turn:g.turn.number,revision:g.revision,seq:g.sequence,begin,end,moves};
}

// Restore against a trusted saved Game and the authoritative transaction
// boundary. A saved choice can never override a seat, a card or a move.
export function restoreLoss(g:Game,s:NightWatch,begin:number,saved:string){
  const w=lossWindow(g,s,begin);
  if(w && JSON.stringify(w)===saved)return w;
}

// This function runs in the private dispatcher, never from a UI card list.
export function alchemy(g:Game,s:NightWatch,begin:number,saved:string,accept:boolean,previous:Game=g){
  // A real submitted choice forks a fresh transfer ledger. Validate the
  // original receipt against its own frame, then post only new transfers.
  if(previous!==g && (previous.scenario!==g.scenario || previous.seed!==g.seed ||
      previous.revision+1!==g.revision || previous.sequence!==g.sequence ||
      previous.guardian!==g.guardian || !active(g,s,g.sequence)))return;
  const w=restoreLoss(previous,s,begin,saved);
  if(!w)return;
  s.consumed={revision:previous.revision,end:w.end};
  if(!accept)return "declined";
  const actor=s.owner;
  recordSkill(g,actor,yeCha.versionKey,"sk-16350","judge");
  const card=takeTop(g);
  if(card===null)return "empty";
  processCard(g,card,deck);
  trace(g,{point:"判定牌生效前",actor,card});
  return {actor,card,seats:seatOrder(g,g.turn.seat),turn:g.turn.number,seq:g.sequence};
}

type Trial={actor:number;card:number;seats:number[];turn:number;seq:number};

// Consume one seat at a time. The host passes null if that seat declines or
// cannot replace the judgement. No private alternatives enter the event log.
export function settleAlchemy(g:Game,s:NightWatch,t:Trial,seat:number,card:number|null){
  if(!active(g,s,t.seq) || t.actor!==s.owner || t.turn!==g.turn.number ||
     !g.resolving.includes(t.card) || seat!==t.seats[0])return;
  const p=g.players[seat];
  if(card!==null){
    const name=has(p,"鬼才")?"鬼才":has(p,"鬼道")?"鬼道":undefined;
    if(!name || p.life!=="alive")return;
    const pool=name==="鬼才"?p.hand:owned(p).filter(id=>isBlack(printed(g,p,id)));
    if(!retrialCards(g,p,pool).includes(card))return;
    swapJudge(g,{kind:"swapJudge",actor:seat,old:t.card,card,name});
    t.card=card;
    t.seq=g.sequence;
  }
  t.seats.shift();
  if(t.seats.length)return "next";
  const actor=t.actor,red=!isBlack(printed(g,g.players[actor],t.card));
  emit(g,{type:"judge",actor,card:t.card,name:"丹术"});
  recordSkill(g,actor,yeCha.versionKey,"sk-16350",red?"red":"black");
  if(red)g.stack.push(healOne(actor));
  g.stack.push({kind:"settle",card:t.card});
  trace(g,{point:"判定牌生效后",actor,card:t.card});
  return red?"red":"black";
}
