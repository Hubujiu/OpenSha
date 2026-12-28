import {skillEvents} from "../../content/skill-events.ts";
import {compileEvents} from "../skill-dsl/events.ts";
import type {CompiledEvent,EventBody,EventInstruction,EventPoint,FaceClass,Selection,Subject} from "../skill-dsl/events.ts";
import type {Attack,Effect,Game,Judge,Option,Player,Use} from "../model.ts";
import type {Suit} from "../cards.ts";
import {pip} from "../cards.ts";
import {has,learned} from "../abilities/loadout.ts";
import {cost} from "../abilities/payment.ts";
import {barred} from "../abilities/vows.ts";
import {attackRange,canDuel,distance,publicName,seatOrder} from "../rules.ts";
import {drawCount} from "../ruleset/core.ts";
import {pick,takeTop} from "../zones.ts";
import {zoneSelections} from "../use.ts";
import {deck,processCard} from "../movement.ts";
import {rule} from "../vm.ts";

export const eventPrograms=compileEvents(skillEvents);
const byKey=new Map(eventPrograms.map(row=>[row.key,row]));
const byId=new Map(eventPrograms.map(row=>[row.id,row]));
export const eventProgram=(name:string)=>byKey.get(name);
const bonusRules=eventPrograms.filter(a=>a.bonus);

export type EventContext={
  id:number;actor:number;source?:number;amount?:number;costs?:number[];
  revealed?:number;strike?:Attack;use?:Use;normal?:number;
};
type Binding={seats?:number[];cards?:number[];selected?:number|null};
export type EventCursor=EventContext & {block:number;index:number};
export type EventEffect=
  | ({kind:"eventChoice"}&EventCursor)
  | ({kind:"eventStart"}&EventContext)
  | {kind:"distribute";actor:number;title:string;count:number;others:boolean;priority:number;ids?:number[];then?:EventContext};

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
export function enabled(a:CompiledEvent,sourceAlive:boolean,materials:number){
  return a.when.every(test=>test==="livingSource"?sourceAlive:materials>0);
}
const subject=(ctx:EventContext,k:Subject)=>{
  const seat=k==="owner"?ctx.actor:ctx.source;
  if(seat==null)throw Error("Unbound event subject");
  return seat;
};
const face=(g:Game,id:number)=>pip(g.scenario.cards[id])+" "+g.scenario.cards[id].name;
const pricePool=(p:Player,kind:"hand"|"owned")=>kind==="hand"?p.hand:[...p.hand,...Object.values(p.equipment)];
const label=(g:Game,a:CompiledEvent,ctx:EventContext,s:string)=>
  s.replaceAll("{skill}",a.key).replaceAll("{costs}",(ctx.costs??[]).map(id=>face(g,id)).join("、"))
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

function lower(g:Game,a:CompiledEvent,ctx:EventContext,body:EventBody,b:Binding={},start=0):Effect[]{
  const result:Effect[]=[];
  const actor=ctx.actor,seat=(k:Subject)=>subject(ctx,k);
  const index=a.blocks.indexOf(body);
  if(index<0)throw Error("Uninstalled event block");
  for(let pc=start;pc<body.length;pc++){
    const op=body[pc];
    switch(op[0]){
      case "announce":result.push({kind:"logSkill",actor,name:a.key});break;
      case "choose":
        result.push({...ctx,kind:"eventChoice",block:index,index:pc});break;
      case "turnBonus":result.push({kind:"flag",name:a.key});break;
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
        const cursor:EventCursor={...ctx,block:index,index:pc};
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
        const cards=op[1]==="costs"?ctx.costs!:[ctx.revealed!];
        for(const card of cards)if(g.resolving.includes(card))result.push({kind:"gain",actor,card});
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
        result.push({kind:"draw",actor:seat(op[1]),count:Math.max(0,n+op[3])});break;
      }
      case "damage":
        result.push({kind:"damage",source:seat(op[1]),target:seat(op[2]),damage:op[3],nature:op[4],spread:false});break;
      case "take":{
        const seats=op[1]==="seats"?b.seats!:[seat(op[1])];
        const card=op[2]==="randomHand"?null:b.selected;
        if(card===undefined)throw Error("Unbound zone");
        for(const target of seats)result.push({kind:"take",actor,target,card,obtain:op[3]==="obtain"});
        break;
      }
      case "pay":
        if(!b.cards?.length)throw Error("Unbound event price");
        result.push(op[2]==="single"?{kind:"discard",actor:seat(op[1]),card:b.cards[0]}:cost(seat(op[1]),a.key,b.cards));
        break;
      case "distribute":
        result.push({kind:"distribute",title:a.key,actor,count:op[1],others:op[2]==="others",priority:op[3]});break;
    }
  }
  return result;
}

function operation<T extends "choose"|"judge">(e:EventCursor,kind:T){
  const a=byId.get(e.id);
  const op=a?.blocks[e.block]?.[e.index];
  if(!a || op?.[0]!==kind)throw Error("Unknown event continuation");
  return {a,op:op as T extends "choose"?Offer:Judgment};
}
export function eventChoice(g:Game,e:Extract<EventEffect,{kind:"eventChoice"}>){
  const {a,op}=operation(e,"choose");
  const actor=subject(e,op[1]),p=g.players[actor];
  if(p.life==="dead")return;
  const options:Option[]=alternatives(g,a,e,actor,op[3]).map(({binding,...o})=>({
    ...o,steps:lower(g,a,e,op[5],binding),
  }));
  const fallback=lower(g,a,e,op[6]);
  if(!options.length){g.stack.push(...fallback.reverse());return;}
  options.push({label:label(g,a,e,op[4]),steps:fallback});
  const suffix=label(g,a,e,op[2]);
  pick(g,actor,a.key+(suffix?" · "+suffix:""),options);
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
  return judge.cursor?operation(judge.cursor,"judge").a.key:judge.reason;
}

export function startEvent(g:Game,ctx:EventContext){
  const a=byId.get(ctx.id);
  if(!a || !g.players[ctx.actor])throw Error("Unknown event");
  if(!has(g.players[ctx.actor],a.key))throw Error("Unowned event");
  if(a.point==="injured" && (!Number.isSafeInteger(ctx.amount) || ctx.amount!<=0 ||
      ctx.source!=null&&!g.players[ctx.source] || ctx.costs&&new Set(ctx.costs).size!==ctx.costs.length) ||
    a.point==="beforeEvasion" && ctx.strike?.source!==ctx.actor ||
    a.point==="targeted" && (ctx.use?.target!==ctx.actor || ctx.use.checkedRedirect))
    throw Error("Invalid event subject");
  const source=ctx.source!=null && g.players[ctx.source]?.life!=="dead";
  const costs=ctx.costs?.filter(id=>g.resolving.includes(id));
  if(g.players[ctx.actor].life!=="alive" || !enabled(a,source,costs?.length??0))return;
  if(a.point==="judged" && (ctx.revealed==null||!g.resolving.includes(ctx.revealed)))return;
  // All alternatives observe the same draw query, including its journal.
  const normal=a.point==="replaceDraw"?drawCount(g):undefined;
  g.stack.push(...lower(g,a,{...ctx,costs,normal},a.body).reverse());
}

export function distribute(g:Game,e:Extract<EventEffect,{kind:"distribute"}>){
  const {actor}=e;
  const seats=seatOrder(g,actor).filter(i=>!e.others||i!==actor);
  const ids=e.ids?.slice()??[];
  if(!seats.length || g.players[actor].life==="dead"){
    for(const card of ids)g.stack.push({kind:"settle",card});
    return;
  }
  if(!e.ids){
    for(let i=0;i<e.count;i++){
      const id=takeTop(g);
      if(id==null)break;
      ids.push(id);
      processCard(g,id,deck);
    }
  }
  const [card,...rest]=ids;
  if(card==null)return;
  pick(g,actor,e.title+" · "+face(g,card),seats.map(target=>{
    const steps:Effect[]=[{kind:"gain",actor:target,card}];
    if(rest.length)steps.push({...e,ids:rest});
    else if(e.then)steps.push({kind:"eventStart",...e.then});
    return {label:publicName(g.players[target]),target,priority:target===actor?e.priority:0,steps};
  }));
}
