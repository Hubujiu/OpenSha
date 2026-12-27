import type {Game,Use} from "../model.ts";
import {useTimings} from "../model.ts";
import {hand} from "../movement.ts";
import type {Transfer} from "../movement.ts";
import {canDuel} from "../rules.ts";
import {permissions} from "../ruleset/permissions.ts";
import {commit} from "../use.ts";
import {def,draw} from "../zones.ts";
import {eligible,printed} from "./filters.ts";
import {announce} from "./jobs.ts";

export const yuanTanShiHuai={versionKey:"msgs-16520-classic",skillIds:["sk-16522","sk-16524"]} as const;
// Private, serialized alongside one owner. Never put this in a public event or view.
export type Plunder={versionKey:string;actor:number;marked:number[]};
function active(g:Game,s:Plunder){
  const p=g.players[s.actor];
  return s.versionKey===yuanTanShiHuai.versionKey && !g.result && p?.life==="alive" && !p.concealed;
}

// Call on each committed transfer in order, at the phase where it happened.
// Removing the mark on departure matters if the same physical card comes back.
export function plunderMoves(g:Game,s:Plunder,moves:readonly Transfer[]){
  if(s.versionKey!==yuanTanShiHuai.versionKey)return;
  const zone=hand(s.actor),marks=new Set(s.marked);
  const tag=active(g,s) && g.turn.number>0 && !(g.turn.seat===s.actor && g.turn.phase==="draw");
  for(const {id,src,dst} of moves){
    if(src===dst)continue;
    if(src===zone)marks.delete(id);
    if(dst===zone && tag)marks.add(id);
  }
  s.marked=[...marks];
}
export function ignoredHand(g:Game,s:Plunder,id:number){
  return active(g,s) && s.marked.includes(id) && g.players[s.actor].hand.includes(id);
}
export function countedHand(g:Game,s:Plunder){
  return g.players[s.actor].hand.filter(id=>!ignoredHand(g,s,id)).length;
}

// This restriction applies to uses and responses, not a discard or transfer.
// Check before paying any materials, including in converted uses.
export function plunderPermits(g:Game,s:Plunder,face:string,ids:readonly number[]){
  return !ids.some(id=>ignoredHand(g,s,id)) || (ids.length===1 && face==="杀");
}
export function plunderSlash(g:Game,s:Plunder,card:number,kind:"use"|"respond"){
  if(!ignoredHand(g,s,card) || g.turn.lockedHand===s.actor)return;
  const slash=g.scenario.cards.find(c=>c.name==="杀");
  if(!slash || permissions(g,s.actor)?.(kind,slash,{card})===false)return;
  return {actor:s.actor,card,as:"杀"};
}

type Strike={actor:number;turn:number;target:number;rank:number;seq:number;closed:boolean};

// One opportunity per fully settled use, not per damage event or target.
export function chainWindow(g:Game,s:Plunder,step:{point:string;use:Use}):Strike|undefined{
  const u=step.use,t=u.target;
  if(!active(g,s) || step.point!==useTimings[11] || u.actor!==s.actor || t===null ||
    t===s.actor || !g.players[t] || !canDuel(g.players[t]) || u.extra?.length ||
    (u.chosen && (u.chosen.length!==1 || u.chosen[0]!==t)) || !g.scenario.cards[u.card])return;
  const ids=u.materials??[u.card];
  if(ids.length!==1 || !g.scenario.cards[ids[0]])return;
  const e=def(g,u).effect;
  if(e.kind!=="attack" || e.aim!=="other")return;
  const rank=printed(g,g.players[s.actor],ids[0]).rank;
  if(!Number.isInteger(rank) || rank<1 || rank>=13)return;
  return {actor:s.actor,turn:g.turn.number,target:t,rank,seq:g.sequence,closed:false};
}

// The dispatcher holds the window privately and accepts only the owner's answer.
export function chainSlash(g:Game,s:Plunder,w:Strike,card:number|null){
  if(!active(g,s) || w.closed || w.actor!==s.actor || g.turn.number!==w.turn ||
    w.seq!==g.sequence || g.prompt || !canDuel(g.players[w.target]))return;
  if(card===null){w.closed=true;return "decline"}
  const actor=s.actor,p=g.players[actor];
  if(!p.hand.includes(card) || g.turn.lockedHand===actor || printed(g,p,card).rank<=w.rank)return;
  const converted=ignoredHand(g,s,card);
  const use:Use={actor,target:w.target,card,...(converted?{as:"杀"}:{})};
  const face=def(g,use),e=face.effect;
  if(e.kind!=="attack" || e.aim!=="other" || !eligible(g,use,face,w.target) ||
    permissions(g,actor)?.("use",face,use)===false)return;
  w.closed=true;
  const start=g.transfers.length;
  announce(g,actor,"连斩");
  if(converted)announce(g,actor,"寇掠");
  commit(g,use,false);
  draw(g,p,1);
  plunderMoves(g,s,g.transfers.slice(start));
  return "slash";
}
