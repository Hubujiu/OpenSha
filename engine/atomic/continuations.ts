import type {CardId,Seat} from "../cards.ts";
import type {DamageEffect,Effect,Game} from "../model.ts";
import {permitted} from "./access.ts";

type Step<K extends Effect["kind"]>=Extract<Effect,{kind:K}>;
type Interceptor=NonNullable<Step<"applyDamage">["after"]>;
const gates=["redirect","enhance","prevent","replace"] as const satisfies readonly Interceptor[];
type Interruption=Interceptor|"open"|"accepted"|"paid";

function natural(value:number){
  if(!Number.isSafeInteger(value)||value<0)throw Error("Invalid continuation value");
  return value;
}

function cardId(g:Game,id:CardId){
  if(natural(id)>=g.scenario.cards.length)throw Error("Missing continuation card");
}

function unique(ids:readonly number[]){
  if(!Array.isArray(ids)||new Set(ids).size!==ids.length)throw Error("Invalid continuation list");
  for(const id of ids)natural(id);
}

function participants(source:Seat|null,target:Seat){
  natural(target);
  if(source!==null)natural(source);
}

function checkHit(hit:DamageEffect){
  if(hit.kind!=="damage"||!["normal","fire","thunder"].includes(hit.nature)||typeof hit.spread!=="boolean")
    throw Error("Invalid suspended damage");
  participants(hit.source,hit.target);
  natural(hit.damage);
  if(hit.card!==undefined)natural(hit.card);
  if(hit.materials!==undefined)unique(hit.materials);
}

// Only the scheduler and installed interpreters own these continuations.
// They are not portable instructions. The same pending hit must remain
// visible while a damage bill parks the window and adjusts its amount.
export const suspend=Object.freeze({
  settle(card:CardId):Step<"settle">{
    return {kind:"settle",card:natural(card)};
  },
  market(actor:Seat,card:CardId):Step<"market">{
    return {kind:"market",actor:natural(actor),card:natural(card)};
  },
  show(actor:Seat,source:Seat,card:CardId,cause:CardId):Step<"show">{
    return {kind:"show",actor:natural(actor),source:natural(source),card:natural(card),cause:natural(cause)};
  },
  applyDamage(hit:DamageEffect,stage:Interruption):Step<"applyDamage">{
    checkHit(hit);
    if(stage==="open")return {kind:"applyDamage",hit};
    if(stage==="accepted")return {kind:"applyDamage",hit,accepted:true};
    if(stage==="paid")return {kind:"applyDamage",after:"enhance",hit};
    if(!gates.includes(stage))throw Error("Invalid damage checkpoint");
    return {kind:"applyDamage",hit,after:stage};
  },
  afterDamage(hit:DamageEffect,amount:number,hitSeq?:number,counterSeq?:number,injuryTicket?:number):Step<"afterDamage">{
    checkHit(hit);
    if(!natural(amount))throw Error("Missing health debit");
    return {kind:"afterDamage",actor:hit.target,source:hit.source,amount,card:hit.card,materials:hit.materials,
      ...(hitSeq===undefined?{}:{hitSeq:natural(hitSeq)}),...(counterSeq===undefined?{}:{counterSeq:natural(counterSeq)}),
      ...(injuryTicket===undefined?{}:{injuryTicket:natural(injuryTicket)})};
  },
  distress(target:Seat,source:Seat|null):Step<"distress">{
    participants(source,target);
    return {kind:"distress",target,source};
  },
  rescue(source:Seat|null,target:Seat,rest:readonly Seat[],retry?:Seat):Step<"rescue">{
    participants(source,target);
    const seats=retry===undefined?rest.slice():[retry,...rest];
    unique(seats);
    return {kind:"rescue",source,target,seats};
  },
});

// A decision can be stale even when its original options were legal.
export function verifyReveal(g:Game,e:Step<"show">){
  permitted(g,"address",e.source);
  cardId(g,e.cause);
  cardId(g,e.card);
  if(!permitted(g,"recipient",e.actor)||!g.players[e.actor].hand.includes(e.card))
    throw Error("Expired revealed hand");
}

// The training and contest interception precedes every unaccepted resume.
// Accepting that offer skips the ordinary redirect, enhance and prevent
// windows. A possible replacement still has its own independent right.
export function damageWindow(g:Game,e:Step<"applyDamage">){
  const {hit,after,accepted}=e;
  checkHit(hit);
  permitted(g,"address",hit.target);
  if(hit.source!==null)permitted(g,"address",hit.source);
  if(hit.card!==undefined)cardId(g,hit.card);
  for(const id of hit.materials??[])cardId(g,id);
  if(accepted!==undefined&&typeof accepted!=="boolean"||accepted&&after!==undefined||
     after!==undefined&&!gates.includes(after))throw Error("Invalid damage checkpoint");
  const index=accepted?gates.indexOf("replace"):after===undefined?0:gates.indexOf(after)+1;
  return {host:!accepted,redirect:index===0,enhance:index<=1,prevent:index<=2,replace:index<=3};
}

export function nextRescuer(g:Game,e:Step<"rescue">){
  permitted(g,"address",e.target);
  if(e.source!==null)permitted(g,"address",e.source);
  if(g.players[e.target].life!=="dying")return {action:"closed"} as const;
  unique(e.seats);
  for(const seat of e.seats)permitted(g,"address",seat);
  const [actor,...rest]=e.seats;
  return actor===undefined?{action:"fall"} as const:{action:"offer",actor,rest} as const;
}
