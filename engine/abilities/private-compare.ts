// Real shared two-seat comparison transaction. Trusted host owns the private
// state; never expose it in a public perspective or accept arbitrary client state.
import type {Game} from "../model.ts";
import {processCard} from "../movement.ts";
import {detach,emit,settle} from "../zones.ts";
import {printed} from "./filters.ts";
import {has,muted} from "./loadout.ts";
export type ComparePending={owner:number;target:number;turn:number;first?:number};
export type CompareOutcome={owner:number;target:number;cards:[number,number];ranks:[number,number];winner:number|null;loser:number|null;transferStart:number;sequenceStart:number};
export function compareTargets(g:Game,owner:number):number[]{
  const a=g.players[owner];
  if(!g.scenario.identity||g.scenario.training||g.scenario.contest||g.result!==null||g.draft||g.turn.phase!=="play"||
     g.turn.seat!==owner||g.turn.skipped.includes("play")||!a||a.life!=="alive"||a.concealed||a.pressure||muted(a)||!a.hand.length)return [];
  return g.players.filter(t=>t!==a&&t.life==="alive"&&t.hand.length>0&&!has(t,"谦节")).map(t=>t.seat);
}
export function beginCompare(g:Game,at:number,owner:number,target:number|null):ComparePending|null{
  if(at!==g.revision||target===null||!compareTargets(g,owner).includes(target))return null;
  return {owner,target,turn:g.turn.number};
}
export function compareMenu(g:Game,s:ComparePending,viewer:number):number[]{
  if(s.turn!==g.turn.number||!compareTargets(g,s.owner).includes(s.target)||
    viewer!==(s.first===undefined?s.owner:s.target)||s.first!==undefined&&!g.players[s.owner].hand.includes(s.first))return [];
  return g.players[viewer].hand.slice();
}
export function outcomeOf(g:Game,owner:number,target:number,a:number,b:number):CompareOutcome{
  const ranks:[number,number]=[printed(g,g.players[owner],a).rank,printed(g,g.players[target],b).rank];
  return {owner,target,cards:[a,b],ranks,winner:ranks[0]===ranks[1]?null:ranks[0]>ranks[1]?owner:target,
    loser:ranks[0]===ranks[1]?null:ranks[0]>ranks[1]?target:owner,transferStart:g.transfers.length,sequenceStart:g.sequence};
}
export function seal(g:Game,s:ComparePending,at:number,viewer:number,card:number):
  {kind:"sealed";pending:ComparePending}|{kind:"compared";outcome:CompareOutcome}|undefined{
  if(at!==g.revision||!compareMenu(g,s,viewer).includes(card))return;
  if(s.first===undefined)return {kind:"sealed",pending:{...s,first:card}};
  if(card===s.first)return;
  const r=outcomeOf(g,s.owner,s.target,s.first,card),a=g.players[s.owner],b=g.players[s.target];
  processCard(g,s.first,detach(g,a,s.first));processCard(g,card,detach(g,b,card));
  emit(g,{type:"reveal",actor:s.owner,card:s.first});emit(g,{type:"reveal",actor:s.target,card});
  settle(g,s.first);settle(g,card);
  return {kind:"compared",outcome:r};
}
