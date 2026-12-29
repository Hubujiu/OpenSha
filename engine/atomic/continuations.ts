import type {CardId,Seat} from "../cards.ts";
import type {Attack,Assist,DamageEffect,Effect,Game,Judge,Use} from "../model.ts";
import {legacyJudgments} from "../model.ts";
import {sameData} from "../same-data.ts";
import {eventPrograms,interceptPrograms,reactionPrograms,judgmentPrograms} from "../skill-dsl/installed.ts";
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

// Creation requires a complete route. Reads from the existing saved-game type
// are checked again before a card is reserved or a suspended route is resumed.
type Start={actor:Seat}&(
  |{reason:"paidJudgment";program:number;source:Seat}
  |{reason:"intercept";intercept:NonNullable<Judge["intercept"]>}
  |{reason:"reaction";reaction:number}
  |{reason:"event";cursor:NonNullable<Judge["cursor"]>;source?:Seat;attack?:Attack}
  |{reason:"delay";use:Use}
  |{reason:"八卦阵";attack:Attack}
  |{reason:"八卦阵";assist:Assist}
  |{reason:typeof legacyJudgments[number];source?:Seat}
);

function checkJudge(j:Judge){
  const invalid=()=>{throw Error("Invalid judgment continuation")};
  natural(j.actor);
  if(j.source!==undefined)natural(j.source);
  function only(...fields:(keyof Judge)[]){
    for(const key of Object.keys(j))if(key!=="actor"&&key!=="reason"&&!fields.some(k=>k===key))invalid();
  }
  if(j.attack){
    if(j.attack.kind!=="attack")invalid();
    natural(j.attack.source);
    natural(j.attack.target);
    natural(j.attack.card);
  }
  switch(j.reason){
    case "paidJudgment":
      only("program","source");
      if(j.source===undefined||!judgmentPrograms.some(p=>p.id===j.program&&p.judgmentRule==="paid"))invalid();
      return;
    case "intercept":{
      only("intercept");
      const i=j.intercept;
      if(!i||!interceptPrograms.some(p=>p.id===i.id&&p.timing==="replace")||i.hit.source!==j.actor)return invalid();
      checkHit(i.hit);
      return;
    }
    case "reaction":
      only("reaction");
      if(!reactionPrograms.some(p=>p.id===j.reaction&&p.on==="injuredPoint"))invalid();
      return;
    case "event":{
      only("cursor","source","attack");
      const c=j.cursor;
      if(!c||c.actor!==j.actor||c.source!==j.source||!sameData(c.strike,j.attack))return invalid();
      const program=eventPrograms.find(p=>p.id===c.id);
      if(program?.blocks[natural(c.block)]?.[natural(c.index)]?.[0]!=="judge"||
         (program.point==="beforeEvasion"?c.strike?.source!==j.actor:c.strike!==undefined))invalid();
      return;
    }
    case "delay":
      only("use");
      if(!j.use||j.use.judging!==true||j.use.target!==j.actor)return invalid();
      natural(j.use.actor);
      natural(j.use.card);
      return;
    case "八卦阵":
      if(j.attack){
        only("attack");
        if(j.attack.target!==j.actor)invalid();
      }else{
        only("assist");
        const a=j.assist;
        if(!a||a.kind!=="assist"||a.actor!==j.actor||a.checked!==true||a.request.kind!=="evade")return invalid();
        const r=a.request;
        if(r.attack?.kind!=="attack"||r.attack.target!==r.actor||r.attack.source!==r.source||
           r.attack.card!==r.card||r.attack.damage!==r.damage||r.attack.nature!==r.nature)invalid();
        unique([r.actor,j.actor,...a.rest]);
      }
      return;
    default:
      only("source");
      if(!legacyJudgments.includes(j.reason))invalid();
  }
}

function checkSwap(actor:Seat,card:CardId,old:CardId,name:string,obtain?:boolean,queryId?:number){
  natural(actor);
  if(natural(card)===natural(old)||typeof name!=="string"||!name.trim()||
     obtain!==undefined&&typeof obtain!=="boolean"||queryId!==undefined&&(!natural(queryId)||obtain===undefined))
    throw Error("Invalid retrial continuation");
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
  judge(card:CardId):Step<"judge">{
    return {kind:"judge",card:natural(card)};
  },
  judgeStart(judge:Start):Step<"judgeStart">{
    checkJudge(judge);
    return {kind:"judgeStart",judge};
  },
  replaceJudge(judge:Judge,revealed:CardId,seats:readonly Seat[]):Step<"replaceJudge">{
    checkJudge(judge);
    unique(seats);
    return {kind:"replaceJudge",judge,revealed:natural(revealed),seats:seats.slice()};
  },
  swapJudge(actor:Seat,card:CardId,old:CardId,name:string,obtain?:boolean,queryId?:number):Step<"swapJudge">{
    checkSwap(actor,card,old,name,obtain,queryId);
    return {kind:"swapJudge",actor,card,old,name,...(obtain===undefined?{}:{obtain}),...(queryId===undefined?{}:{queryId})};
  },
  judgeResult(judge:Judge,revealed:CardId):Step<"judgeResult">{
    checkJudge(judge);
    return {kind:"judgeResult",judge,revealed:natural(revealed)};
  },
  judgeReward(actor:Seat,card:CardId):Step<"judgeReward">{
    return {kind:"judgeReward",actor:natural(actor),card:natural(card)};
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

// The replacement has already passed its activation guards. Its immutable
// source, required evidence and program must still agree before any draw.
export function replacementProgram(g:Game,j:Judge){
  if(j.reason!=="intercept"||!j.intercept)throw Error("Missing judgement program");
  const {hit,id}=j.intercept,a=interceptPrograms.find(p=>p.id===id);
  if(a?.timing!=="replace"||hit.source!==j.actor||g.players[j.actor]?.general?.versionKey!==a.versionKey||
     a.when.includes("slash")&&!hit.slash||a.when.includes("direct")&&hit.propagated||
     a.when.includes("useFrame")&&hit.card===undefined)throw Error("Invalid judgement provenance");
  return a;
}

export function judgmentWindow(g:Game,j:Judge,revealed?:CardId,seats?:readonly Seat[]){
  checkJudge(j);
  permitted(g,"address",j.actor);
  if(j.source!==undefined)permitted(g,"address",j.source);
  if(j.intercept)replacementProgram(g,j);
  if(j.use){
    permitted(g,"address",j.use.actor);
    cardId(g,j.use.card);
  }
  const strike=j.attack??(j.assist?.request.kind==="evade"?j.assist.request.attack:undefined);
  if(strike){
    permitted(g,"address",strike.source);
    permitted(g,"address",strike.target);
    cardId(g,strike.card);
  }
  for(const seat of j.assist?.rest??[])permitted(g,"address",seat);
  if(j.reaction!==undefined&&!reactionPrograms.some(p=>
      p.id===j.reaction&&p.versionKey===g.players[j.actor].general?.versionKey))
    throw Error("Expired judgment reaction");
  if(j.intercept){
    const h=j.intercept.hit;
    permitted(g,"address",h.target);
    if(h.card!==undefined)cardId(g,h.card);
    for(const id of h.materials??[])cardId(g,id);
  }
  if(seats!==undefined){
    unique(seats);
    // The original queue is frozen at reveal. A player may subsequently
    // leave play, so recheck clockwise order without recomputing membership.
    let last=-1;
    for(const seat of seats){
      permitted(g,"address",seat);
      const offset=(seat+g.players.length-g.turn.seat)%g.players.length;
      if(offset<=last)throw Error("Invalid retrial order");
      last=offset;
    }
  }
  if(revealed===undefined)return;
  cardId(g,revealed);
  if(!g.resolving.includes(revealed))throw Error("Expired judgment card");
  const p=g.pendingJudgment;
  if(j.reason==="paidJudgment"?(!p||p.program!==j.program||p.owner!==j.source||p.target!==j.actor||p.card!==revealed+1):
      p?.card===revealed+1)throw Error("Expired judgment receipt");
}

export function verifyRetrial(g:Game,e:Step<"swapJudge">){
  checkSwap(e.actor,e.card,e.old,e.name,e.obtain,e.queryId);
  permitted(g,"address",e.actor);
  cardId(g,e.card);
  cardId(g,e.old);
}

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
