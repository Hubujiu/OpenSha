import {recordSkill,trialStamp,saveTrial,loadTrial,type TrialBinding} from "./h1-05.ts";
import { isBlack } from "../cards.ts";
import type { Game } from "../model.ts";
import { deck,gear,hand,processCard } from "../movement.ts";
import { seatOrder,has } from "../rules.ts";
import { allowed } from "../ruleset/permissions.ts";
import { swapJudge } from "../judge.ts";
import { commit } from "../use.ts";
import { draw,emit,takeTop,trace } from "../zones.ts";
import { eligible,printed,retrialCards } from "./filters.ts";
import { owned } from "./jobs.ts";
import { muted } from "./loadout.ts";

export const luoSha={
  versionKey:"msgs-16351-classic",skillIds:["sk-16346","sk-16353","sk-16355"],
  revision:36439,mode:"驱鬼逐邪",stage:3,hp:12,maxHp:12,
} as const;

// Issued by the stage dispatcher only after selecting this boss. No matching
// by name, portrait, skill title, or the team to which the actor belongs.
export type FlameWatch=TrialBinding & {
  declined?:number;
  pending?:string;
  consumed?:{revision:number;end:number};
};
function active(g:Game,s:FlameWatch,seq:number){
  const p=g.players[s.owner];
  return !!trialStamp(g,s) && s.versionKey===luoSha.versionKey && s.mode===luoSha.mode && s.stage===luoSha.stage &&
    g.result===null && seq===g.sequence && p?.life==="alive" && !p.concealed && !muted(p);
}

function starts(g:Game,s:FlameWatch,seq:number,phase:"prepare"|"play"){
  const e=g.events[g.events.length-1];
  return !s.pending && active(g,s,seq) && g.turn.seat===s.owner && g.turn.phase===phase &&
    e?.seq===seq && e.turn===g.turn.number && e.type==="phase" && e.actor===s.owner && e.phase===phase;
}

// sk-16346. Compulsory. No draw IDs are included in the public event.
export function demonPath(g:Game,s:FlameWatch,seq:number){
  if(!starts(g,s,seq,"prepare"))return false;
  recordSkill(g,s,"sk-16346","base");
  draw(g,g.players[s.owner],2);
  return true;
}

// sk-16353. As in 神速, the card ID is an immutable catalog face. It is
// never moved, consumed or treated as a physical payment.
export function commandBeasts(g:Game,s:FlameWatch,seq:number,accept:boolean){
  if(!starts(g,s,seq,"play") || s.declined===seq || g.players[s.owner].pressure)return;
  const actor=s.owner,card=g.scenario.cards.findIndex(c=>c.name==="南蛮入侵");
  const face=g.scenario.cards[card],use={actor,card,target:null,as:"南蛮入侵",materials:[]};
  if(!face || !allowed(g,actor,"@canUse",face) ||
      !g.players.some(p=>p.life==="alive" && p.seat!==actor && eligible(g,use,face,p.seat)))return;
  if(!accept){s.declined=seq;return "declined"}
  recordSkill(g,s,"sk-16353","base");
  commit(g,use,false);
  return "play";
}

// sk-16355. Call once per complete movement group. "begin" is the private
// transfer cursor saved by the dispatcher before the first move of the group.
// A transfer between two of this seat's own zones is not a loss.
export function lossWindow(g:Game,s:FlameWatch,begin:number){
  const owner=s.owner,end=g.transfers.length;
  if(s.pending || !active(g,s,g.sequence) || g.turn.seat===owner || g.players[owner].pressure ||
     !Number.isSafeInteger(begin) || begin<0 || begin>=end ||
     (s.consumed?.revision===g.revision && begin<s.consumed.end))return;
  const personal=(z:number)=>z===hand(owner) || z===gear(owner);
  const moves=g.transfers.slice(begin);
  const loss=moves.some((m,i)=>personal(m.src) && !personal(m.dst) &&
    !moves.slice(i+1).some(n=>n.id===m.id && personal(n.dst)));
  if(!loss)return;
  return {begin,end,moves};
}

// The private movement boundary is supplied by the dispatcher. Never accept
// a replacement boundary or a restored transfer list from a client.
export function saveLoss(g:Game,s:FlameWatch,begin:number){
  const w=lossWindow(g,s,begin);
  if(w)return saveTrial(g,s,w);
}
export function restoreLoss(g:Game,s:FlameWatch,begin:number,saved:string){
  const w=lossWindow(g,s,begin);
  if(w)return loadTrial(g,s,saved,state=>JSON.stringify(w)===JSON.stringify(state)?w:undefined);
}

type Pending={phase:"judge";card:number;seats:number[]}|{phase:"target";card:number};
function checkpoint(g:Game,s:FlameWatch,state:Pending) {
  s.pending=saveTrial(g,s,state);
  return s.pending;
}

// The host holds the trusted checkpoint. Reject a replay of a previous
// exposure even when consuming a pass generated no public event.
function resume(g:Game,s:FlameWatch,saved:string) {
  if(!active(g,s,g.sequence) || !s.pending || s.pending!==saved)return;
  return loadTrial<Pending>(g,s,saved,value=>{
    const v=value as Pending;
    if(!v || !Number.isSafeInteger(v.card) || !g.resolving.includes(v.card) ||
       g.turn.seat===s.owner)return;
    if(v.phase==="target"){
      const e=g.events[g.events.length-2];
      if(e?.type==="judge" && e.actor===s.owner && e.name==="魔炎" && e.card===v.card &&
        !isBlack(printed(g,g.players[s.owner],v.card)))return {phase:"target",card:v.card};
    }
    if(v.phase==="judge" && Array.isArray(v.seats) && v.seats.length){
      const order=seatOrder(g,g.turn.seat);
      if(v.seats.length<=order.length &&
         JSON.stringify(v.seats)===JSON.stringify(order.slice(-v.seats.length)))
        return {phase:"judge",card:v.card,seats:[...v.seats]};
    }
  });
}

export function ignite(g:Game,s:FlameWatch,begin:number,saved:string,accept:boolean,previous:Game=g){
  // A real submitted choice forks a fresh transfer ledger. Validate the
  // original receipt against its own frame, then post only new transfers.
  if(previous!==g && (previous.scenario!==g.scenario || previous.seed!==g.seed ||
      previous.revision+1!==g.revision || previous.sequence!==g.sequence ||
      previous.guardian!==g.guardian || !active(g,s,g.sequence)))return;
  const w=restoreLoss(previous,s,begin,saved);
  if(!w)return;
  s.consumed={revision:previous.revision,end:w.end};
  if(!accept)return "declined";
  recordSkill(g,s,"sk-16355","judge");
  const card=takeTop(g);
  if(card===null)return "empty";
  processCard(g,card,deck);
  trace(g,{point:"判定牌生效前",actor:s.owner,card});
  checkpoint(g,s,{phase:"judge",card,seats:seatOrder(g,g.turn.seat)});
  return "judge";
}

export function settleFlame(g:Game,s:FlameWatch,saved:string,seat:number,card:number|null){
  const t=resume(g,s,saved);
  if(t?.phase!=="judge" || seat!==t.seats[0])return;
  const p=g.players[seat];
  if(card!==null){
    const name=has(p,"鬼才")?"鬼才":has(p,"鬼道")?"鬼道":undefined;
    if(!name || p.life!=="alive")return;
    const pool=name==="鬼才"?p.hand:owned(p).filter(id=>isBlack(printed(g,p,id)));
    if(!retrialCards(g,p,pool).includes(card))return;
    swapJudge(g,{kind:"swapJudge",actor:seat,old:t.card,card,name});
    t.card=card;
  }
  t.seats.shift();
  if(t.seats.length){
    checkpoint(g,s,t);
    return "next";
  }
  const actor=s.owner,red=!isBlack(printed(g,g.players[actor],t.card));
  emit(g,{type:"judge",actor,card:t.card,name:"魔炎"});
  recordSkill(g,s,"sk-16355",red?"red":"black");
  trace(g,{point:"判定牌生效后",actor,card:t.card});
  if(red && g.players.some(q=>q.life==="alive" && q.seat!==actor))
    checkpoint(g,s,{phase:"target",card:t.card});
  else {
    delete s.pending;
    g.stack.push({kind:"settle",card:t.card});
  }
  return red?"red":"black";
}

// Red is compulsory. Only the boss may choose. Standard damage processing
// applies armor, link propagation, dying and rescue after settling the judge.
export function chooseVictim(g:Game,s:FlameWatch,saved:string,actor:number,target:number){
  const t=resume(g,s,saved);
  if(t?.phase!=="target" || actor!==s.owner || target===actor ||
    !Number.isSafeInteger(target) || g.players[target]?.life!=="alive")return false;
  delete s.pending;
  g.stack.push({kind:"damage",source:actor,target,damage:2,nature:"fire",spread:true},
    {kind:"settle",card:t.card});
  return true;
}
