import {announceSkill} from "./apply.ts";
import {atom} from "./commands.ts";
import type {Game,Option} from "../model.ts";
import type {CounterProgram} from "../skill-dsl/counters.ts";
import {counterFor} from "../skill-dsl/counter-book.ts";
import {cardCode,compareHands,decodeCard,followFor,paidColour,reactionMenu,scoped} from "../skill-dsl/counters.ts";
import {has,publicName} from "../rules.ts";
import {isBlack} from "../cards.ts";
import {pick,randomIndex} from "../zones.ts";
import {label} from "../abilities/jobs.ts";
import {printed} from "../abilities/filters.ts";

type Stage="wait"|"choose"|"pay"|"extra"|"afterHit"|"afterPay";
export type CounterTicket=Readonly<{program:number;owner:number;source:number;amount:number;turn:number;
  index:number;seq:number;stage:Stage}>;
export type CounterTrace=Readonly<{seq:number;op:string;value:number;card:number;stamp:number;pos:number;roll:number}>;
export type CounterStep={kind:"damageResponse";seq:number;stage:Stage;value:number};
const job=(seq:number,stage:Stage,value=0):CounterStep=>({kind:"damageResponse",seq,stage,value});
const source=(q:CounterTicket)=>q.source===0?null:q.source-1;

function log(g:Game,q:CounterTicket,op:string,value=0,card=0,stamp=0,roll=0){
  (g.counterSteps??=[]).push({seq:q.seq,op,value,card,stamp,pos:g.transfers.length,roll});
}

// Never mutate a retained frame. The innermost real damage suspends its
// parent until all rescue, replacement and equipment effects have settled.
export function bindDamage(g:Game){
  if(!g.scenario.identity)return;
  const hit=g.applied?.at(-1);
  if(!hit)return;
  const a=counterFor(g.players[hit.target].general?.versionKey);
  if(!a)return;
  const q:CounterTicket={program:a.id,owner:hit.target,source:hit.source===null?0:hit.source+1,
    amount:hit.amount,turn:hit.turn,index:hit.index,seq:g.sequence,stage:"wait"};
  g.counterPending=[q,...g.counterPending??[]];
  log(g,q,"issue",0,0,q.seq);
  return q.seq;
}
export function queueReaction(g:Game,seq?:number){
  if(seq!==undefined)g.stack.push(job(seq,"wait"));
}
function advance(g:Game,q:CounterTicket,stage?:Stage){
  const rest=g.counterPending!.slice(1);
  if(stage)g.counterPending=[{...q,stage},...rest];
  else if(rest.length)g.counterPending=rest;
  else delete g.counterPending;
}
function announce(g:Game,a:CounterProgram,q:CounterTicket,branchId:string){
  announceSkill(g,atom.announce(q.owner,a.title,{versionKey:a.versionKey,
    skillId:a.key.slice(a.versionKey.length+1),sourceId:"printed",branchId}));
  return g.sequence;
}
export function discardOptions(g:Game,q:CounterTicket,a:CounterProgram,stage:"pay"|"extra"){
  const options:Option[]=[];
  for(const t of g.players){
    if(t.life!=="alive"||!scoped(a,q.owner,source(q),t.seat))continue;
    const option=(id:number|null)=>options.push({target:t.seat,card:id??undefined,
      label:publicName(t)+" · "+(id===null?"随机手牌":label(g,id)),
      steps:[job(q.seq,stage,cardCode(t.seat,id))]});
    if(t.seat===q.owner)t.hand.forEach(option);else if(t.hand.length)option(null);
    Object.values(t.equipment).forEach(option);
  }
  return options;
}
function chooseReaction(g:Game,a:CounterProgram,q:CounterTicket,live:boolean){
  const options=reactionMenu(a,discardOptions(g,q,a,"pay").length>0,live);
  if(!options.length){log(g,q,"empty");advance(g,q);return;}
  log(g,q,"open");advance(g,q,"choose");
  pick(g,q.owner,a.title,options.map(value=>({
    label:value===1?a.discard[4]:value===2?a.damage[2]:"放弃",steps:[job(q.seq,"choose",value)]})));
}
function sourceDamage(g:Game,a:CounterProgram,q:CounterTicket,first:boolean){
  const cue=first?a.damage[3]:followFor(a,"discard")![3];
  log(g,q,first?"hit":"bonus",first?2:0,0,announce(g,a,q,cue));
  const follow=first&&!!followFor(a,"damage");
  advance(g,q,follow?"afterHit":undefined);
  if(follow)g.stack.push(job(q.seq,"afterHit"));
  g.stack.push(atom.damage(q.owner,q.source-1,a.damage[1],"normal",false));
}
function blindHand(g:Game,target:number){
  const hand=g.players[target].hand;
  if(!hand.length)throw Error("Expired blind hand");
  return hand[randomIndex(g,hand.length)];
}
function discardReaction(g:Game,a:CounterProgram,q:CounterTicket,value:number){
  if(!discardOptions(g,q,a,q.stage==="pay"?"pay":"extra").some(o=>(o.steps[0] as CounterStep).value===value))
    throw Error("Expired reaction payment");
  const {target,card}=decodeCard(value),id=card??blindHand(g,target);
  const follow=q.stage==="pay"&&q.source!==0&&paidColour(a,isBlack(printed(g,g.players[target],id)));
  log(g,q,"discard",value,id+1,announce(g,a,q,a.discard[6]),card===null?g.rng:0);
  advance(g,q,follow?"afterPay":undefined);
  if(follow)g.stack.push(job(q.seq,"afterPay"));
  g.stack.push(atom.discard(target,id));
}
function afterHit(g:Game,a:CounterProgram,q:CounterTicket,live:boolean){
  if(!live||!compareHands(a,g.players[q.owner].hand.length,g.players[q.source-1].hand.length)){
    log(g,q,"stop");advance(g,q);return;
  }
  const options=discardOptions(g,q,a,"extra");
  log(g,q,options.length?"extra":"exhausted",0,0,announce(g,a,q,followFor(a,"damage")![3]));
  advance(g,q,options.length?"extra":undefined);
  if(options.length)pick(g,q.owner,a.title+" · "+a.discard[5],options);
}
export function resumeReaction(g:Game,e:CounterStep){
  const q=g.counterPending?.[0];
  if(!q||q.seq!==e.seq||q.stage!==e.stage)throw Error("Detached damage response");
  const p=g.players[q.owner],a=counterFor(p.general?.versionKey);
  if(!a||a.id!==q.program)throw Error("Foreign damage response");
  if(p.life!=="alive"||p.concealed||g.draft||g.result!==null||!has(p,a.key)){
    log(g,q,"expire");advance(g,q);return;
  }
  const live=g.players[q.source-1]?.life==="alive";
  switch(q.stage){
    case "wait":return chooseReaction(g,a,q,live);
    case "choose":
      if(e.value===0){log(g,q,"pass");advance(g,q);return;}
      if(e.value===2&&live)return sourceDamage(g,a,q,true);
      if(e.value!==1)throw Error("Invalid reaction branch");
      log(g,q,"pay",1);advance(g,q,"pay");
      pick(g,q.owner,a.title+" · "+a.discard[5],discardOptions(g,q,a,"pay"));return;
    case "pay":case "extra":return discardReaction(g,a,q,e.value);
    case "afterHit":return afterHit(g,a,q,live);
    case "afterPay":
      if(live)return sourceDamage(g,a,q,false);
      log(g,q,"stop");advance(g,q);return;
  }
}
