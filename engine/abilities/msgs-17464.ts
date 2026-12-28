import type { Action,Game } from "../model.ts";
import { receive,trash } from "../movement.ts";
import { legalActions,sameAction } from "../rules.ts";
import { canGift } from "../ruleset/permissions.ts";
import { dispatch } from "../triggers.ts";
import { commit } from "../use.ts";
import { detach,draw,emit,remove } from "../zones.ts";
import { muted } from "./loadout.ts";

// BWIKI 17464@40681, 17496@40676, 17498@40677.
export const mouGuoyouzhi={
  versionKey:"msgs-17464-classic",name:"谋郭攸之",version:"经典",
  skills:{"sk-17496":"裨阙","sk-17498":"忠纯"},
} as const;
const printed={kind:"skill",versionKey:mouGuoyouzhi.versionKey,sourceId:"printed"} as const;
export const guoAddresses={
  view:{...printed,skillId:"sk-17496",branchId:"view"},
  returnCard:{...printed,skillId:"sk-17498",branchId:"return"},
} as const;

// Private host continuation. Replay trusted discard/phase hooks and choices
// on the same seed, or resume this JSON data alongside the matching Game.
// Use monotonic phase IDs in modes with repeated play or end phases.
export type GuoState={
  versionKey:string;actor:number;
  playId:number;endId:number;
  discards:{turn:number;cards:number[]};
  bique?:{turn:number;target:number;names?:number};
  use?:{turn:number;actor:number;card:number};
};
export function bindGuo(key:string,actor:number):GuoState{
  if(key!==mouGuoyouzhi.versionKey||!Number.isSafeInteger(actor)||actor<0)throw Error("Invalid 谋郭攸之");
  return {versionKey:key,actor,playId:-1,endId:-1,discards:{turn:-1,cards:[]}};
}
function publish(g:Game,s:GuoState,address:typeof guoAddresses[keyof typeof guoAddresses]){
  emit(g,{type:"skill",origin:{versionKey:address.versionKey,sourceId:address.sourceId,skillId:address.skillId,branchId:address.branchId},actor:s.actor,name:mouGuoyouzhi.skills[address.skillId]});
  return {address,seq:g.sequence,committed:true,visibility:"public"} as const;
}
function enabled(g:Game,s:GuoState,name:string){
  const p=g.players[s.actor];
  return s.versionKey===mouGuoyouzhi.versionKey&&p?.life==="alive"&&g.result===null&&
    !p.concealed&&!muted(p)&&!p.pressure&&p.withheld!==name&&!s.bique&&!s.use;
}
function play(g:Game,s:GuoState){
  return g.turn.seat===s.actor&&g.turn.phase==="play"&&!g.turn.skipped.includes("play")&&
    (!g.prompt||g.prompt.kind==="play"&&g.prompt.actor===s.actor);
}
// Attribute variants are still the same card name for the gift and X.
function nameOf(g:Game,id:number){
  const name=g.scenario.cards[id].name;
  return name==="火杀"||name==="雷杀"?"杀":name;
}

// The host authenticates s.actor for activation. Merely opening a target
// picker cannot reveal a hand. Committing the look consumes the phase use.
export function viewBique(g:Game,s:GuoState,at:number,target:number|null,phaseId=g.turn.number){
  if(at!==g.revision||!enabled(g,s,"裨阙")||!play(g,s)||!Number.isSafeInteger(phaseId)||
    phaseId<=s.playId||target===null||target===s.actor||g.players[target]?.life!=="alive")return;
  s.playId=phaseId;
  s.bique={turn:g.turn.number,target};
  return publish(g,s,guoAddresses.view);
}
export function biqueChoice(g:Game,s:GuoState,viewer:number){
  const w=s.bique,p=g.players[s.actor];
  if(!w||s.versionKey!==mouGuoyouzhi.versionKey||viewer!==s.actor||w.turn!==g.turn.number||
    !play(g,s)||g.result!==null||p?.life!=="alive")return;
  if(w.names!==undefined)return {kind:"refill",count:Math.max(0,w.names-p.hand.length)} as const;
  const hand=g.players[w.target].hand.slice();
  const held=new Set(hand.map(id=>nameOf(g,id)));
  const eligible=p.hand.filter(id=>!held.has(nameOf(g,id))&&canGift(g,s.actor,id));
  return {kind:"gift",target:w.target,hand,eligible} as const;
}
export function giftBique(g:Game,s:GuoState,at:number,actor:number,ids:readonly number[]){
  const q=biqueChoice(g,s,actor);
  if(at!==g.revision||q?.kind!=="gift"||new Set(ids).size!==ids.length||
    ids.some(id=>!q.eligible.includes(id)))return false;
  if(!ids.length){delete s.bique;return true;}
  const t=g.players[q.target],p=g.players[actor];
  if(t.life!=="alive")return false;
  // Eligible names are tested against the pre-transfer hand as a batch.
  s.bique={turn:g.turn.number,target:q.target,names:new Set(ids.map(id=>nameOf(g,id))).size};
  for(const id of ids)receive(g,t,id,detach(g,p,id,id===ids[0]),false);
  dispatch(g,{point:"获得牌后",actor:q.target,amount:ids.length});
  return true;
}
export function refillBique(g:Game,s:GuoState,at:number,actor:number,accept:boolean){
  const q=biqueChoice(g,s,actor);
  if(at!==g.revision||q?.kind!=="refill"||typeof accept!=="boolean")return false;
  delete s.bique;
  if(accept&&q.count)draw(g,g.players[actor],q.count);
  return true;
}

// Trusted discard-reason hook, after the move. A used, recast or broken
// card in the waste is not a discard fact. Keep facts beyond the event ring.
export function recordGuoDiscard(g:Game,s:GuoState,actor:number,card:number){
  if(s.versionKey!==mouGuoyouzhi.versionKey||actor!==g.turn.seat||!g.discardPile.includes(card))return false;
  if(s.discards.turn!==g.turn.number)s.discards={turn:g.turn.number,cards:[]};
  if(s.discards.cards.includes(card))return false;
  s.discards.cards.push(card);
  return true;
}
function end(g:Game){
  return g.turn.phase==="end"&&!g.turn.skipped.includes("end")&&g.prompt===null&&
    g.players[g.turn.seat].life==="alive"&&g.result===null;
}
export function zhongchunChoices(g:Game,s:GuoState,viewer:number,phaseId=g.turn.number):number[]{
  if(viewer!==s.actor||!enabled(g,s,"忠纯")||!end(g)||s.discards.turn!==g.turn.number||
    !Number.isSafeInteger(phaseId)||phaseId<=s.endId)return [];
  return s.discards.cards.filter(id=>g.discardPile.includes(id));
}
// Host authenticates s.actor. A refusal consumes this end-phase offer.
export function returnZhongchun(g:Game,s:GuoState,at:number,card:number|null,phaseId=g.turn.number){
  const choices=zhongchunChoices(g,s,s.actor,phaseId);
  if(at!==g.revision||!choices.length||card!==null&&!choices.includes(card))return;
  s.endId=phaseId;
  if(card===null)return;
  const actor=g.turn.seat;
  remove(g.discardPile,card);
  receive(g,g.players[actor],card,trash);
  s.use={turn:g.turn.number,actor,card};
  return publish(g,s,guoAddresses.returnCard);
}
function useWindow(g:Game,s:GuoState,viewer:number){
  const w=s.use;
  if(w&&s.versionKey===mouGuoyouzhi.versionKey&&w.actor===viewer&&viewer===g.turn.seat&&
    w.turn===g.turn.number&&end(g))return w;
}
// Generate legal uses of this physical card only. The end-phase invitation
// leaves play-phase Slash expenditure untouched; range and target gates stay.
export function zhongchunUses(g:Game,s:GuoState,viewer:number):Action[]{
  const w=useWindow(g,s,viewer);
  if(!w||!g.players[viewer].hand.includes(w.card))return [];
  const actions=legalActions({...g,turn:{...g.turn,attacks:0},prompt:{kind:"play",actor:viewer}});
  return actions.filter(a=>a.type==="play"&&a.card===w.card&&!a.as&&!a.materials);
}
export function useZhongchun(g:Game,s:GuoState,at:number,actor:number,action:Action|null){
  if(at!==g.revision||!useWindow(g,s,actor))return false;
  if(action===null){delete s.use;return true;}
  const a=zhongchunUses(g,s,actor).find(x=>sameAction(x,action));
  if(a?.type!=="play")return false;
  delete s.use;
  commit(g,{actor,card:a.card,target:a.target,extra:a.extra},false,actor,false);
  return true;
}
