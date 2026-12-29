import { enqueueEffects } from "./stack.ts";
import {suspend} from "./continuations.ts";
import {ruleEdition} from "../../content/identity-pool.ts";
import {eventAt} from "../skill-dsl/event-editions.ts";
import {atom} from "./commands.ts";
import {judgmentById} from "../skill-dsl/judgment-book.ts";
import {reactionById} from "../skill-dsl/reaction-book.ts";
import {interceptById} from "../skill-dsl/intercept-book.ts";
import {eventPrograms} from "../skill-dsl/installed.ts";
export {eventPrograms};
import type {CompiledEvent,EventBody,EventInstruction,EventPoint,FaceClass,Selection,Subject} from "../skill-dsl/events.ts";
import type {Attack,Effect,Game,Judge,Option,Player,Use} from "../model.ts";
import type {Suit} from "../cards.ts";
import {pip} from "../cards.ts";
import {has,learned} from "../abilities/loadout.ts";
import {cost} from "../abilities/payment.ts";
import {barred} from "../abilities/vows.ts";
import {attackRange,canDuel,distance,publicName,seatOrder} from "../rules.ts";
import {drawCount} from "../ruleset/core.ts";
import {canGift} from "../ruleset/permissions.ts";
import {statusChange} from "../status.ts";
import {pick} from "../zones.ts";
import {zoneSelections} from "../use.ts";
import {reservePile} from "./pile.ts";
import {rule} from "../vm.ts";

const byKey=new Map(eventPrograms.map(row=>[row.key,row]));
const byId=new Map(eventPrograms.map(row=>[row.id,row]));
export const eventProgram=(name:string)=>byKey.get(name);
const bonusRules=eventPrograms.filter(a=>a.bonus);
const qualified=(a:CompiledEvent)=>a.key.startsWith(a.versionKey+"/");

export type EventContext={
  id:number;actor:number;source?:number;amount?:number;costs?:number[];
  revealed?:number;strike?:Attack;use?:Use;normal?:number;
};
type Binding={seats?:number[];cards?:number[];selected?:number|null};
export type EventCursor=EventContext & {block:number;index:number};
export type EventEffect=
  | ({kind:"eventChoice"}&EventCursor)
  | ({kind:"eventCondition";recipient?:number}&EventCursor)
  | ({kind:"eventGifts";given:number;offer?:{card:number;target:number}}&EventCursor)
  | {kind:"eventTurnOver";id:number;actor:number}
  | ({kind:"eventStart"}&EventContext)
  | {kind:"distribute";actor:number;title:string;count:number;others:boolean;priority:number;ids?:number[];then?:EventContext;allocation?:{id:number;point:number}};

type Offer=Extract<EventInstruction,readonly ["choose",...unknown[]]>;
type Judgment=Extract<EventInstruction,readonly ["judge",...unknown[]]>;

export function eventRules(owner:Player|readonly string[],point:EventPoint){
  return eventPrograms.filter(row=>row.point===point && ("seat" in owner?has(owner,row.key):owner.includes(row.key)));
}
export function turnBonus(flags:readonly string[],shape:FaceClass){
  let n=0;
  for(const a of bonusRules)if(flags.includes(a.key)&&a.bonus![1].includes(shape))n+=a.bonus![2];
  return n;
}
export function nextPoint(count:number){
  return count>1?count-1:null;
}
export function enabled(a:CompiledEvent,sourceAlive:boolean,materials:number,claimed=false){
  return a.when.every(test=>test==="livingSource"?sourceAlive:test==="unclaimed"?!claimed:materials>0);
}
const subject=(ctx:EventContext,k:Subject)=>{
  const seat=k==="owner"?ctx.actor:ctx.source;
  if(seat==null)throw Error("Unbound event subject");
  return seat;
};
const face=(g:Game,id:number)=>pip(g.scenario.cards[id])+" "+g.scenario.cards[id].name;
const pricePool=(p:Player,kind:"hand"|"owned")=>kind==="hand"?p.hand:[...p.hand,...Object.values(p.equipment)];
const label=(g:Game,a:CompiledEvent,ctx:EventContext,s:string)=>
  s.replaceAll("{skill}",a.title??a.key).replaceAll("{card}",ctx.revealed==null?"":face(g,ctx.revealed)).replaceAll("{costs}",(ctx.costs??[]).map(id=>face(g,id)).join("、"))
    .replaceAll("{pip}",ctx.revealed==null?"":pip(g.scenario.cards[ctx.revealed]));

// Expand only one- and two-element choices. Longer materials use the
// incremental private selector with one new card per reply.
export function bundles(xs:readonly number[],min:number,max:number){
  if(min<1||max>2||min>max)throw Error("Invalid choice bounds");
  const result:number[][]=[];
  for(let i=0;i<xs.length;i++){
    if(min===1)result.push([xs[i]]);
    if(max===2)for(let j=i+1;j<xs.length;j++)result.push([xs[i],xs[j]]);
  }
  return result;
}
type Alternative={label:string;priority:number;card?:number;target?:number;binding:Binding};
function alternatives(g:Game,a:CompiledEvent,ctx:EventContext,actor:number,s:Selection):Alternative[]{
  const p=g.players[actor];
  switch(s[0]){
    case "living":return g.players.filter(q=>q.life==="alive"&&(s[1]==="all"||q!==p)).map(q=>({
      target:q.seat,label:publicName(q),priority:q===p?s[2]:s[3],binding:{seats:[q.seat]},
    }));
    case "button":return [{label:label(g,a,ctx,s[1]),priority:s[2],binding:{}}];
    case "seats":{
      const targets=seatOrder(g,actor).filter(i=>i!==actor && g.players[i].hand.length);
      return bundles(targets,s[2],s[3]).map(seats=>({
        label:seats.map(i=>publicName(g.players[i])).join("、"),priority:seats.length===1?s[4]:s[5],binding:{seats},
      }));
    }
    case "zone":
      return zoneSelections(g,actor,subject(ctx,s[1]),s[2]==="obtain",s[3])
        .map(({card,label,priority})=>({label,priority,binding:{selected:card}}));
    case "price":
      return bundles(pricePool(p,s[1]),s[2],s[2]).map(cards=>({
        label:cards.map(id=>face(g,id)).join("＋"),priority:s[3],binding:{cards},
      }));
    case "cardSeat":{
      const use=ctx.use!;
      const options:Alternative[]=[];
      for(const card of pricePool(p,s[1])){
        const range=attackRange(g,p,card);
        for(const other of g.players){
          const target=other.seat;
          if(target===use.actor || target===actor || !canDuel(other) || use.extra?.includes(target))continue;
          if(g.scenario.training && (use.chosen?.includes(target) || barred(g,use.actor,target)&&!use.insist))continue;
          if(distance(g,actor,target,card)>range)continue;
          options.push({label:g.scenario.cards[card].name+" → "+publicName(other),card,target,
            priority:s[3],binding:{cards:[card],seats:[target]}});
        }
      }
      return options;
    }
  }
}

function announcement(a:CompiledEvent,actor:number,branchId?:string):Extract<Effect,{kind:"logSkill"}>{
  if(!a.title)return atom.announce(actor,a.key);
  if(!branchId)throw Error("Missing printed skill branch");
  return atom.announce(actor,a.title,{
    versionKey:a.versionKey,skillId:a.key.slice(a.versionKey.length+1),sourceId:"printed",branchId,
  });
}
function lower(g:Game,a:CompiledEvent,ctx:EventContext,body:EventBody,b:Binding={},start=0):Effect[]{
  const result:Effect[]=[];
  const actor=ctx.actor,seat=(k:Subject|"recipient")=>{
    if(k!=="recipient")return subject(ctx,k);
    if(b.seats?.length!==1)throw Error("Unbound recipient");
    return b.seats[0];
  };
  const index=a.blocks.indexOf(body);
  if(index<0)throw Error("Uninstalled event block");
  for(let pc=start;pc<body.length;pc++){
    const op=body[pc];
    switch(op[0]){
      case "recordChoice":throw Error("Missing physical evidence");
      case "announce":result.push(announcement(a,actor,op[1]));break;
      case "drawTo":case "ifHandBelow":
        result.push({...ctx,kind:"eventCondition",block:index,index:pc,recipient:b.seats?.[0]});break;
      case "turnOver":result.push(atom.turnOver(actor,a.id));break;
      case "giveUpTo":
        result.push({...ctx,kind:"eventGifts",block:index,index:pc,given:0});break;
      case "choose":
        result.push({...ctx,kind:"eventChoice",block:index,index:pc});break;
      case "turnBonus":result.push(atom.flag(a.key));break;
      case "nextPoint":{
        const amount=nextPoint(ctx.amount!);
        if(amount===null)break;
        const next={id:a.id,actor,source:ctx.source,amount,costs:ctx.costs};
        // A distributor owns the rest of its batch until the last private
        // reply. Do not put the next trigger below that pending decision.
        const last=result.at(-1);
        if(last?.kind==="distribute")last.then=next;
        else result.push({kind:"eventStart",...next});
        break;
      }
      case "again":result.push({kind:"eventStart",id:a.id,actor});break;
      case "judge":{
        // ctx may be an eventChoice. Its tag belongs to the consumed
        // effect and must not escape into a newly issued judgment cursor.
        const {id,source,amount,costs,revealed,strike,use,normal}=ctx;
        const cursor:EventCursor={id,actor,source,amount,costs,revealed,strike,use,normal,block:index,index:pc};
        result.push({kind:"judgeStart",judge:{actor,reason:"event",cursor,source:ctx.source,attack:ctx.strike}});
        break;
      }
      case "resolveStrike":
        if(!ctx.strike)throw Error("Unbound strike");
        result.push(op[1]==="normal"?ctx.strike:{kind:"hit",attack:ctx.strike});break;
      case "resumeUse":{
        const use=ctx.use!;
        const target=op[1]==="original"?use.target:b.seats?.[0];
        if(target==null)throw Error("Unbound target");
        result.push({kind:"target",use:{...use,checkedRedirect:true,target}});break;
      }
      case "claim":{
        const cards=op[1]==="judgement"?[ctx.revealed!]:ctx.costs??[];
        for(const card of cards)if(g.resolving.includes(card))result.push(atom.claim(actor,card));
        break;
      }
      case "arrangeTop":{
        const live=seatOrder(g,actor).length;
        const trained=op[3]==="survey" && learned(g.players[actor],a.key);
        const look=trained?rule("survey",live):op[2]==="living"?Math.min(live,op[1]):op[1];
        result.push({kind:"stars",actor,title:a.key,remaining:[],top:[],bottom:[],look,
          ...(trained?{repeat:g.turn.phase==="prepare"}:{})});
        break;
      }
      case "draw":{
        const n=op[2]==="normal"?ctx.normal!:op[2]==="amount"?ctx.amount!:op[2];
        result.push(atom.draw(seat(op[1]),Math.max(0,n+op[3])));break;
      }
      case "damage":
        result.push(atom.damage(seat(op[1]),seat(op[2]),op[3],op[4],false));break;
      case "take":{
        const seats=op[1]==="seats"?b.seats!:[seat(op[1])];
        const card=op[2]==="randomHand"?null:b.selected;
        if(card===undefined)throw Error("Unbound zone");
        for(const target of seats)result.push(atom.take(actor,target,card,op[3]==="obtain"));
        break;
      }
      case "pay":
        if(!b.cards?.length)throw Error("Unbound event price");
        result.push(op[2]==="single"?atom.discard(seat(op[1]),b.cards[0]):cost(seat(op[1]),a.key,b.cards));
        break;
      case "distribute":
        result.push({kind:"distribute",title:a.title??a.key,actor,count:op[1],others:op[2]==="others",priority:op[3],
          ...(op[4]==="freeOrder"?{allocation:{id:a.id,point:ctx.amount!}}:{})});break;
    }
  }
  return result;
}

function operation<T extends "choose"|"judge">(e:EventCursor,kind:T,edition:0|1=1){
  const a=eventAt(e.id,edition);
  const op=a?.blocks[e.block]?.[e.index];
  if(!a || op?.[0]!==kind)throw Error("Unknown event continuation");
  return {a,op:op as T extends "choose"?Offer:Judgment};
}
export function eventChoice(g:Game,e:Extract<EventEffect,{kind:"eventChoice"}>){
  const {a,op}=operation(e,"choose",ruleEdition(g.scenario));
  const actor=subject(e,op[1]),p=g.players[actor];
  if(p.life==="dead")return;
  const options:Option[]=alternatives(g,a,e,actor,op[3]).map(({binding,...o})=>({
    ...o,steps:lower(g,a,e,op[5],binding),
  }));
  const fallback=lower(g,a,e,op[6]);
  if(!options.length){enqueueEffects(g,...fallback.reverse());return;}
  options.push({label:label(g,a,e,op[4]),steps:fallback});
  const suffix=label(g,a,e,op[2]);
  pick(g,actor,(a.title??a.key)+(suffix?" · "+suffix:""),options);
  if(a.repeat==="point"&&e.block===0&&e.index===0&&ruleEdition(g.scenario)===1&&g.prompt?.kind==="pick")
    g.prompt.pointOffer=[a.id,e.amount!];
}

export function branchPlan(cursor:EventCursor,suit:Suit){
  const {a,op}=operation(cursor,"judge");
  const body=op[1].includes(suit)?op[2]:op[3];
  return {block:a.blocks.indexOf(body),before:body[0]?.[0]==="claim"};
}

export function judgementBranch(g:Game,judge:Judge,id:number,suit:Suit){
  if(!judge.cursor)throw Error("Missing judgement program");
  const {block,before}=branchPlan(judge.cursor,suit);
  const a=byId.get(judge.cursor.id)!;
  const body=a.blocks[block];
  const ctx={...judge.cursor,revealed:id};
  return {before,after:lower(g,a,ctx,body,{},before?1:0)};
}
export function judgementName(judge:Judge){
  if(judge.reason==="paidJudgment"){
    const a=judgmentById(judge.program!);
    if(a?.judgmentRule!=="paid")throw Error("Invalid paid judgment identity");
    return a.title;
  }
  if(judge.reaction!==undefined)return reactionById(judge.reaction).title;
  return judge.intercept?interceptById(judge.intercept.id).title:judge.cursor?operation(judge.cursor,"judge").a.key:judge.reason;
}

export function startEvent(g:Game,ctx:EventContext){
  const a=eventAt(ctx.id,ruleEdition(g.scenario));
  if(!a || !g.players[ctx.actor])throw Error("Unknown event");
  if(a.record)throw Error("Missing physical evidence");
  if(!has(g.players[ctx.actor],a.key))throw Error("Unowned event");
  if(qualified(a)&&(!g.scenario.identity||g.draft||g.result!==null||g.players[ctx.actor].general?.versionKey!==a.versionKey))
    throw Error("Invalid printed event owner");
  if(a.point==="end"&&(g.turn.seat!==ctx.actor||g.turn.phase!=="end"))throw Error("Expired closing event");
  if(a.point==="injured" && (!Number.isSafeInteger(ctx.amount) || ctx.amount!<=0 ||
      ctx.source!=null&&!g.players[ctx.source] || ctx.costs&&new Set(ctx.costs).size!==ctx.costs.length) ||
    a.point==="beforeEvasion" && ctx.strike?.source!==ctx.actor ||
    a.point==="targeted" && (ctx.use?.target!==ctx.actor || ctx.use.checkedRedirect))
    throw Error("Invalid event subject");
  const source=ctx.source!=null && g.players[ctx.source]?.life!=="dead";
  const costs=ctx.costs?.filter(id=>g.resolving.includes(id));
  const claimed=a.point==="judged"&&g.stack.some(e=>e.kind==="gain"&&e.card===ctx.revealed);
  if(g.players[ctx.actor].life!=="alive" || !enabled(a,source,costs?.length??0,claimed))return;
  if(a.repeat==="point"){
    if(ctx.amount!>255)throw Error("Excessive damage count");
    const amount=nextPoint(ctx.amount!);
    if(amount!==null)enqueueEffects(g,{kind:"eventStart",...ctx,amount});
  }
  if(a.point==="judged" && (ctx.revealed==null||!g.resolving.includes(ctx.revealed)))return;
  // All alternatives observe the same draw query, including its journal.
  const normal=a.point==="replaceDraw"?drawCount(g):undefined;
  enqueueEffects(g,...lower(g,a,{...ctx,costs,normal},a.body).reverse());
}

export function belowHand(size:number,hp:number,cap:number,bound:"hp"|"maxHp"|number){
  const goal=bound==="hp"?hp:bound==="maxHp"?cap:bound;
  return Number.isSafeInteger(size)&&size>=0&&Number.isSafeInteger(goal)&&size<goal;
}
export function drawDeficit(held:number,bound:number,limit:number){
  if(![held,bound,limit].every(Number.isSafeInteger)||held<0||bound<0||limit<1||limit>32)
    throw Error("Invalid hand bound");
  return Math.max(0,Math.min(bound,limit)-held);
}
export function eventCondition(g:Game,e:Extract<EventEffect,{kind:"eventCondition"}>){
  const a=byId.get(e.id),op=a?.blocks[e.block]?.[e.index];
  if(!a||op?.[0]!=="ifHandBelow"&&op?.[0]!=="drawTo")throw Error("Invalid condition");
  const p=g.players[e.actor],q=g.players[op[1]==="recipient"?e.recipient!:subject(e,op[1])];
  if(!p||!q)throw Error("Unbound hand condition");
  if(p.life!=="alive"||q.life!=="alive"||!has(p,a.key))return;
  if(qualified(a)&&(!g.scenario.identity||p.general?.versionKey!==a.versionKey))throw Error("Unowned condition");
  if(op[0]==="drawTo"){
    const count=drawDeficit(q.hand.length,op[2]==="hp"?q.hp:q.maxHp,op[3]);
    if(count)enqueueEffects(g,atom.draw(q.seat,count));
    return;
  }
  if(belowHand(q.hand.length,q.hp,q.maxHp,op[2])){
    const binding=e.recipient==null?{}:{seats:[e.recipient]};
    enqueueEffects(g,...lower(g,a,e,op[3],binding).reverse());
  }
}

export function closingEvent(g:Game,p:Player){
  if(!g.scenario.identity||g.draft||g.turn.seat!==p.seat||p.life!=="alive")return false;
  const rows=eventRules(p,"end").filter(row=>row.versionKey===p.general?.versionKey);
  for(const a of rows)enqueueEffects(g,{kind:"eventStart",actor:p.seat,id:a.id});
  return !!rows.length;
}
export function eventTurnOver(g:Game,e:Extract<EventEffect,{kind:"eventTurnOver"}>){
  const a=byId.get(e.id),p=g.players[e.actor];
  if(!a?.closing?.flip||g.turn.phase!=="end"||g.turn.seat!==e.actor||!g.scenario.identity||
     p.life!=="alive"||p.general?.versionKey!==a.versionKey||!has(p,a.key))throw Error("Expired orientation change");
  statusChange(g,e.actor,"turnOver");
}

export function giftPairs(hand:readonly number[],living:readonly number[],owner:number,given:number,limit:number){
  if(!Number.isSafeInteger(given)||given<0||given>=limit)return [];
  const targets=living.filter(i=>i!==owner);
  return [...new Set(hand)].flatMap(card=>targets.map(target=>({card,target})));
}

/** Each payment is selected from the current hand. A card acquired after
 * injury is eligible. A recipient who has since died is not. */
export function eventGifts(g:Game,e:Extract<EventEffect,{kind:"eventGifts"}>){
  const {actor,given}=e,p=g.players[actor],a=byId.get(e.id),op=a?.blocks[e.block]?.[e.index];
  if(!a||op?.[0]!=="giveUpTo"||!Number.isSafeInteger(given)||given<0||given>op[2])
    throw Error("Invalid distribution continuation");
  if(!g.scenario.identity||p.general?.versionKey!==a.versionKey||!has(p,a.key)||p.life!=="alive"){
    if(e.offer)throw Error("Lost distribution authority");
    return;
  }
  if(given===op[2]&&!e.offer)return;
  const pairs=giftPairs(p.hand.filter(id=>canGift(g,actor,id)),g.players.filter(t=>t.life==="alive").map(t=>t.seat),
    actor,given,op[2]);
  if(e.offer){
    const {card,target}=e.offer;
    if(!pairs.some(x=>x.card===card&&x.target===target))throw Error("Expired distribution");
    const next={...e,given:given+1,offer:undefined};
    enqueueEffects(g,next,atom.gift(actor,target,[card]),announcement(a,actor,op[4]));
    return;
  }
  if(!pairs.length)return;
  const options:Option[]=pairs.map(({card,target})=>({card,target,label:face(g,card)+" → "+publicName(g.players[target]),
    steps:[{...e,offer:{card,target}}]}));
  options.push({label:op[6],steps:[]});
  pick(g,actor,a.title+" · "+op[5].replaceAll("{n}",String(op[2]-given)),options);
}

export function distribute(g:Game,e:Extract<EventEffect,{kind:"distribute"}>){
  const {actor}=e;
  const seats=seatOrder(g,actor).filter(i=>!e.others||i!==actor);
  const ids=e.ids?.slice()??[];
  if(!seats.length || g.players[actor].life==="dead"){
    for(const card of ids)enqueueEffects(g,suspend.settle(card));
    return;
  }
  if(!e.ids)ids.push(...reservePile(g,"top",e.count));
  if(!ids.length)return;
  const order=e.allocation;
  const options=(order?ids:ids.slice(0,1)).flatMap(card=>{
    const rest=ids.filter(i=>i!==card);
    return seats.map((target):Option=>{
      const steps:Effect[]=[atom.claim(target,card)];
      if(rest.length)steps.push({...e,ids:rest});
      else if(e.then)steps.push({kind:"eventStart",...e.then});
      const name=publicName(g.players[target]);
      return {label:order?face(g,card)+" → "+name:name,...(order?{card}:{}),
        target,priority:target===actor?e.priority:0,steps};
    });
  });
  pick(g,actor,e.title+" · "+(order?"选择牌与获得者":face(g,ids[0])),options);
  if(order&&g.prompt?.kind==="pick")g.prompt.pointOffer=[order.id,order.point,...ids];
}
