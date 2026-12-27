import type {Effect,Game,Option,Player} from "../model.ts";
import {pilotMode} from "../contest/pilot.ts";
import {gainMatching} from "./pile-search.ts";
import {emit,pick} from "../zones.ts";
import {drawN,label,omit,owned} from "./jobs.ts";
import {cost,payment} from "./payment.ts";
import {printed} from "./filters.ts";

import {has} from "./loadout.ts";
import {canTake,decide} from "../ruleset/permissions.ts";
import {listens,snapshot} from "../ruleset/core.ts";
import {atlasKey,grantKey,peiXiu} from "./atlas-binding.ts";
export {peiXiu};

function announce(g:Game,actor:number,index:0|1,branchId:string){
  const origin=pilotMode(g,peiXiu.versionKey) && g.players[actor].general?.versionKey===peiXiu.versionKey ?
    {versionKey:peiXiu.versionKey,skillId:peiXiu.skillIds[index],sourceId:"printed" as const,branchId}:undefined;
  emit(g,{type:"skill",actor,name:index===0?"行图":"爵制",...(origin?{origin}:{})});
}
export type Atlas={versionKey:string;actor:number;previous?:number;lastUseSeq?:number};
const rank=(n:number|undefined):n is number=>n!==undefined && Number.isInteger(n) && n>=1 && n<=13;

// Query before usage limits. This must not spend an action or advance history.
export function scale(s:Atlas,n:number|undefined){
  const p=s.previous;
  const valid=s.versionKey===peiXiu.versionKey && rank(n) && rank(p);
  return {unlimited:valid && n%p===0,draw:valid && p%n===0};
}

// Only call for a committed use (including off-turn use), never for a response
// or preview. A rankless use breaks the comparison chain.
export function atlasUse(g:Game,s:Atlas,useSeq:number,n:number|undefined){
  const p=g.players[s.actor],event=g.events[g.events.length-1];
  if(s.versionKey!==peiXiu.versionKey || !p || p.life==="dead" || p.concealed ||
    !event || event.seq!==useSeq || (event.type!=="play" && !(event.type==="respond" && (event.as??g.scenario.cards[event.card].name)==="无懈可击")) || event.actor!==s.actor ||
    useSeq<=(s.lastUseSeq??-1))return;
  const result=scale(s,n);
  s.lastUseSeq=useSeq;
  s.previous=rank(n)?n:undefined;
  if(result.draw || result.unlimited)announce(g,s.actor,0,result.draw?(result.unlimited?"both":"divisor"):"multiple");
  if(result.draw)g.stack.push(drawN(s.actor,1));
  return result;
}

export function gainRank(g:Game,actor:number,n:number){
  gainMatching(g,actor,id=>g.scenario.cards[id].rank===n);
}

export function grant(g:Game,s:Atlas,seq:number,cards:readonly number[]){
  return g.prompt?.kind==="play" && resolveGrant(g,s,seq,cards);
}
function resolveGrant(g:Game,s:Atlas,seq:number,cards:readonly number[]){
  const p=g.players[s.actor];
  if(s.versionKey!==peiXiu.versionKey || !p || p.life!=="alive" || p.concealed ||
    g.result || seq!==g.sequence || g.turn.seat!==s.actor || g.turn.phase!=="play" ||
    cards.length<2 || new Set(cards).size!==cards.length ||
    cards.some(c=>!grantCards(g,p).includes(c)))return false;
  const sum=cards.reduce((v,c)=>v+printed(g,p,c).rank,0);
  announce(g,s.actor,1,"base");
  payment(g,cost(s.actor,"爵制",cards));
  gainRank(g,s.actor,sum%13 || 13);
  return true;
}

export function atlasFree(g:Game,p:Player,cost?:number|readonly number[]){
  if(!pilotMode(g,peiXiu.versionKey) || p.general?.versionKey!==peiXiu.versionKey || !has(p,atlasKey))return false;
  const id=typeof cost==="number"?cost:cost?.length===1?cost[0]:undefined;
  return id!==undefined && scale({actor:p.seat,versionKey:peiXiu.versionKey,previous:g.atlasRank},
    g.scenario.cards[id]?.rank).unlimited;
}

// Called once after payment and the public use event. A multi-card spear
// has no number. Ordinary responses and recasts never enter this path.
export function recordAtlas(g:Game,p:Player,costs:readonly number[]){
  if(!pilotMode(g,peiXiu.versionKey) || p.general?.versionKey!==peiXiu.versionKey || !has(p,atlasKey))return;
  const state:Atlas={actor:p.seat,versionKey:peiXiu.versionKey,previous:g.atlasRank};
  const n=costs.length===1?g.scenario.cards[costs[0]].rank:undefined;
  if(atlasUse(g,state,g.sequence,n))g.atlasRank=state.previous??0;
}

function grantCards(g:Game,p:Player){
  const book=g.rules.rules;
  const filters=(["@canPay","@discardable"] as const).filter(q=>listens(book,q));
  const view=filters.length?snapshot(g):undefined;
  return owned(p).filter(id=>canTake(g,p.seat,p.seat,false,id) &&
    filters.every(q=>decide(book,view!,q,p.seat,null,g.scenario.cards[id],1,0,1)));
}

export function grantReady(g:Game,p:Player){
  return pilotMode(g,peiXiu.versionKey) && p.general?.versionKey===peiXiu.versionKey &&
    has(p,grantKey) && g.turn.seat===p.seat && p.life==="alive" &&
    g.turn.phase==="play" && grantCards(g,p).length>=2;
}

export function grantMenu(g:Game,e:Extract<Effect,{kind:"selectSkill"}>){
  const {actor,cards}=e;
  const p=g.players[actor];
  if(!grantReady(g,p))throw Error("Invalid grant owner");
  const ready=cards.length>=2;
  const options:Option[]=grantCards(g,p).filter(id=>!cards.includes(id)).map(card=>({
    label:label(g,card),card,priority:ready?0:1,steps:[{...e,cards:[...cards,card]}],
  }));
  if(ready)options.push({label:"确认",priority:2,steps:[{kind:"grantCommit",actor,cards}]});
  pick(g,actor,"爵制 · 已选 "+cards.length,[...options,omit]);
}
export function commitGrant(g:Game,actor:number,cards:readonly number[]){
  if(!grantReady(g,g.players[actor]) || !resolveGrant(g,{versionKey:peiXiu.versionKey,actor},g.sequence,cards))
    throw Error("Invalid grant payment");
}
