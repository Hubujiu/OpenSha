import type {Game} from "../model.ts";
import {resolveEffect} from "../effects.ts";
import {canTake} from "../ruleset/permissions.ts";
import {draw,emit,remove,takeTop} from "../zones.ts";
import {deck,hand,move,processCard,receive,table} from "../movement.ts";
import {muted} from "./loadout.ts";
import {exactSeat} from "./h112.ts";

const key="msgs-2977-classic";
type State={owner:number;matchId:string;versionKey:string;turn:number;revision:number;offset:number;
  gained:number[];later:number[];used?:number;notified?:number;
  pending?:{target:number;phase:number;seq:number};seen?:{actor:number;ids:number[];seq:number}};
type Board=Game & {h112a?:State};
function valid(g:Board,a:number,k:string){
  return k===key && Number.isSafeInteger(a) && g.players[a]?.seat===a && !g.result && !g.draft &&
    !g.scenario.contest && !!(g.scenario.training || g.scenario.identity) && exactSeat(g,a,k);
}
export function bindA(g:Board,owner:number,versionKey:string,matchId:string){
  if(g.h112a || !valid(g,owner,versionKey) || typeof matchId!=="string" || !matchId.trim() ||
    g.players[owner].life!=="alive" || g.players[owner].concealed)return false;
  g.h112a={owner,versionKey,matchId,turn:g.turn.number,revision:g.revision,offset:g.transfers.length,gained:[],later:[]};
  return true;
}
function state(g:Board){
  const s=g.h112a;
  if(s && valid(g,s.owner,s.versionKey))return s;
}
function active(g:Board,name:string){
  const s=state(g);
  if(!s)return;
  const p=g.players[s.owner];
  if(p.life==="alive" && !p.concealed && !muted(p) && p.withheld!==name && (!p.pressure || name==="腹鳞"))return s;
}
function fire(g:Board,s:State,name:string,skillId:string){
  const origin={versionKey:key,skillId,sourceId:"printed",branchId:"base"};
  const e={type:"skill" as const,actor:s.owner,name,origin};
  emit(g,e);
}
// Private comparison against a trusted Game snapshot, never a public save.
export function saveA(g:Board){
  const s=state(g);
  if(s)return JSON.stringify(["H112A/1",g.scenario.id,g.seed,g.revision,g.sequence,g.turn,g.rng,
    s,g.prompt,g.stack,g.transfers,g.players.map(p=>[p.life,p.hp,p.hand]),g.drawPile,g.discardPile]);
}
export function restoreA(g:Board,raw:string){
  if(typeof raw==="string" && saveA(g)===raw)return g;
}
// Reset at the turn event, even if more than one turn runs in this revision.
export function fulinStart(g:Board){
  const s=state(g),e=g.events.at(-1);
  if(!s || s.turn===g.turn.number || e?.type!=="turn" || e.actor!==g.turn.seat || e.turn!==g.turn.number)return false;
  g.h112a={...s,turn:g.turn.number,revision:g.revision,offset:g.transfers.length,gained:[],seen:undefined};
  return true;
}
function synced(g:Board,s:State){
  if(s.turn!==g.turn.number || g.revision<s.revision)return;
  const offset=g.revision===s.revision?s.offset:0;
  if(offset>g.transfers.length)return;
  const zone=hand(s.owner),ids=new Set(s.gained);
  for(const row of g.transfers.slice(offset)){
    if(row.src===row.dst)continue;
    if(row.src===zone)ids.delete(row.id);
    if(row.dst===zone)ids.add(row.id);
  }
  return {...s,revision:g.revision,offset:g.transfers.length,gained:g.players[s.owner].hand.filter(id=>ids.has(id))};
}
export function fulinSync(g:Board){
  const s=state(g),next=s && synced(g,s);
  if(!next)return false;
  g.h112a=next;
  return true;
}
// Pure query. The host must not expose excluded card identities to peers.
export function fulinCards(g:Board,actor:number):number[]{
  const s=active(g,"腹鳞");
  return s?.owner===actor?synced(g,s)?.gained??[]:[];
}
export function fulinDiscard(g:Board,actor:number){
  const s=active(g,"腹鳞");
  if(!s || s.owner!==actor || actor!==g.turn.seat || g.turn.phase!=="discard" ||
    g.turn.skipped.includes("discard") || !fulinCards(g,actor).length)return false;
  const phase=g.events.findLast(e=>e.type==="phase" && e.actor===actor && e.phase==="discard" && e.turn===g.turn.number);
  if(!phase || s.notified===phase.seq)return false;
  g.h112a={...synced(g,s)!,notified:phase.seq};
  fire(g,s,"腹鳞","sk-2999");
  return true;
}

type Mode="look"|"later";
function play(g:Board,a:number){
  if(g.turn.seat!==a || g.turn.phase!=="play" || g.prompt?.kind!=="play" || g.prompt.actor!==a)return;
  return g.events.findLast(e=>e.type==="phase" && e.phase==="play" && e.actor===a && e.turn===g.turn.number)?.seq;
}
// Omitting mode suspends after the blind gain, so the owner can inspect
// the acquired card privately before committing the mandatory follow-up.
export function duliang(g:Board,actor:number,seq:number,target:number|null,mode?:Mode){
  const s=active(g,"督粮"),phase=play(g,actor);
  if(!s || s.pending || actor!==s.owner || g.sequence!==seq || phase==null || s.used===phase ||
    target==null || target===actor || !Number.isSafeInteger(target) || g.players[target]?.life!=="alive" ||
    !g.players[target].hand.length || !canTake(g,actor,target,true,null) ||
    (mode!==undefined && mode!=="look" && mode!=="later") ||
    (mode==="look" && g.drawPile.length+g.discardPile.length<2))return false;
  fire(g,s,"督粮","sk-2998");
  resolveEffect(g,{kind:"take",actor,target,card:null,obtain:true});
  g.h112a={...s,used:phase,pending:{target,phase,seq:g.sequence}};
  delete g.h112a.seen;
  return mode===undefined || finishDuliang(g,actor,g.sequence,mode);
}
export function finishDuliang(g:Board,actor:number,seq:number,mode:Mode){
  const s=state(g),q=s?.pending;
  if(!s || !q || q.seq!==seq || seq!==g.sequence || actor!==s.owner ||
    q.phase!==play(g,actor) || g.players[q.target]?.life!=="alive")return false;
  if(mode==="later"){
    g.h112a={...s,pending:undefined,later:[...s.later,q.target]};
    return true;
  }
  if(mode!=="look" || g.drawPile.length+g.discardPile.length<2)return false;
  const ids:number[]=[];
  // Record the first removal before the second draw can refill the pile.
  for(let i=0;i<2;i++){
    const id=takeTop(g)!;
    processCard(g,id,deck);
    ids.push(id);
  }
  for(const id of ids)if(g.scenario.cards[id].family==="基本"){
    remove(g.resolving,id);
    receive(g,g.players[q.target],id,table);
  }
  for(const id of ids.slice().reverse())if(g.scenario.cards[id].family!=="基本"){
    remove(g.resolving,id);
    g.drawPile.push(id);
    move(g,id,table,deck);
  }
  g.h112a={...s,pending:undefined,seen:{actor:q.target,ids,seq:g.sequence}};
  return true;
}
export function duliangView(g:Board,actor:number){
  const v=state(g)?.seen;
  if(v && v.actor===actor && v.seq===g.sequence)return v.ids.slice();
}
// Add the delayed draw once. Do not consume the ordinary draw body.
export function duliangDraw(g:Board,actor:number){
  const s=state(g),e=g.stack.at(-1);
  if(!s || g.prompt || g.turn.seat!==actor || g.turn.phase!=="draw" || g.turn.skipped.includes("draw") ||
    g.players[actor]?.life!=="alive" || e?.kind!=="phaseBody" || e.phase!=="draw")return false;
  const n=s.later.filter(t=>t===actor).length;
  if(!n)return false;
  g.h112a={...s,later:s.later.filter(t=>t!==actor)};
  draw(g,g.players[actor],n);
  return true;
}
