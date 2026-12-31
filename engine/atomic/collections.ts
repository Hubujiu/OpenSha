import { enqueueEffects } from "./stack.ts";
import {deliverOwned} from "./materials.ts";
import {applyFlag,discardOwned} from "./apply.ts";
import {atom} from "./commands.ts";
import type {Game,Player} from "../model.ts";
import type {CollectionProgram,Discount,Visit} from "../skill-dsl/collections.ts";
import {visitFor,discountFor,discountKey,collectionById,printedSkill,visitSeats,receiveSuit,discountPrice,
  distanceFlag,distanceScope,absentFamily} from "../skill-dsl/collection-book.ts";
import {suitIndex} from "../skill-dsl/reserve-book.ts";
import {owner,publish,ballot} from "./active-skill.ts";
import {owned,label,targetOption} from "../abilities/jobs.ts";
import {canDuel,threatens} from "../rules.ts";
import {cost,payment} from "../abilities/payment.ts";
import {emit} from "../zones.ts";

type Cursor={id:number;actor:number};
type Point={stage:"start";first:number}|{stage:"visit";remaining:readonly number[]}|
  {stage:"show";remaining:readonly number[];card:number}|
  {stage:"pay";cost:number;selected:readonly number[]}|{stage:"offer"}|{stage:"target";target:number};
export type CollectionStep={kind:"collection"}&Cursor&Point;
export type CollectionNote=Cursor&{seq:number;branch:string;seats:number[];cards:number[]};
const step=(a:CollectionProgram,actor:number,point:Point):CollectionStep=>({kind:"collection",id:a.id,actor,...point});
const ready=(g:Game,p:Player,a:CollectionProgram)=>g.turn.phase===a.at&&owner(g,p,printedSkill(a));
function announce(g:Game,a:CollectionProgram,actor:number,branch:string,seats:number[]=[],cards:number[]=[]){
  publish(g,actor,printedSkill(a),branch);
  (g.collectionNotes??=[]).push({id:a.id,actor,seq:g.sequence,branch,seats,cards});
}

export function openVisit(g:Game,p:Player){
  const a=visitFor(p.general?.versionKey);
  if(!a||!ready(g,p,a))return;
  const live=g.players.filter(t=>t.life==="alive");
  if(live.length>1)ballot(g,printedSkill(a),p.seat,a.start[2],live.map(t=>targetOption(t,
    [step(a,p.seat,{stage:"start",first:t.seat})])),true);
}

function nextVisit(g:Game,a:Visit,actor:number,remaining:readonly number[]){
  const index=remaining.findIndex(i=>g.players[i]?.life==="alive"&&g.players[i].hand.length>0);
  if(index<0)return;
  const queue=remaining.slice(index),p=g.players[queue[0]];
  ballot(g,printedSkill(a),p.seat,a.reveal[3],p.hand.map(card=>({
    card,label:label(g,card),priority:1,steps:[step(a,actor,{stage:"show",remaining:queue,card})],
  })));
}

function revealCard(g:Game,a:Visit,p:Player,remaining:readonly number[],card:number){
  const t=g.players[remaining[0]];
  if(!t||t===p||t.life!=="alive"||!t.hand.includes(card)||remaining.includes(p.seat)||
    new Set(remaining).size!==remaining.length)throw Error("Invalid ordered reveal");
  emit(g,{type:"reveal",actor:t.seat,card});
  // Preserve the unvisited suffix below any reaction to this transfer.
  enqueueEffects(g,step(a,p.seat,{stage:"visit",remaining:remaining.slice(1)}));
  if(receiveSuit(a,suitIndex(g.scenario.cards[card].suit))){
    deliverOwned(g,t.seat,p.seat,"handCards",[card]);
    p.heldExempt=[...p.heldExempt??[],card];
  }else{
    discardOwned(g,t.seat,card);
  }
}

export function availableDiscount(g:Game,p:Player){
  const a=discountFor(p.general?.versionKey);
  return a&&ready(g,p,a)&&!g.turn.flags.includes(a.key)?a:undefined;
}
export function distanceRelief(g:Game,p:Player,family:string){
  const a=discountFor(p.general?.versionKey);
  return !!a&&ready(g,p,a)&&distanceScope(a,g.turn.flags,family);
}
export function startDiscount(g:Game,actor:number,key:string){
  const p=g.players[actor],a=availableDiscount(g,p);
  if(!a||a!==discountKey(key))throw Error("Invalid discounted action");
  const price=discountPrice(a,p.equipmentExits??0,a.cost[2]);
  applyFlag(g,atom.flag(key));
  announce(g,a,actor,a.draw[2]);
  enqueueEffects(g,step(a,actor,{stage:"pay",cost:price,selected:[]}),atom.draw(actor,a.draw[1]));
}
function collectPrice(g:Game,a:Discount,p:Player,price:number,selected:readonly number[]){
  const actor=p.seat,pool=owned(p),required=Math.min(price,pool.length);
  if(!Number.isInteger(price)||price<0||price>a.cost[2]||selected.length>required||
    new Set(selected).size!==selected.length||!selected.every(id=>pool.includes(id)))throw Error("Invalid discounted price");
  if(selected.length<required){
    const opts=pool.filter(id=>!selected.includes(id)).map(card=>({card,label:label(g,card),priority:1,
      steps:[step(a,actor,{stage:"pay",cost:required,selected:[...selected,card]})]}));
    return ballot(g,printedSkill(a),actor,a.cost[5]+" · "+selected.length+"/"+required,opts);
  }
  const result=absentFamily(a,selected.map(id=>g.scenario.cards[id].family));
  if(result.offer)enqueueEffects(g,step(a,actor,{stage:"offer"}));
  payment(g,cost(actor,a.title,selected));
  if(result.range)applyFlag(g,atom.flag(distanceFlag(a)));
  announce(g,a,actor,result.branch,[],[...selected]);
}
function offerAttack(g:Game,a:Discount,p:Player,target?:number){
  const actor=p.seat,targets=g.players.filter(t=>t!==p&&canDuel(t)&&threatens(g,p,t.seat));
  if(target===undefined){
    if(targets.length)ballot(g,printedSkill(a),actor,a.offer[6],targets.map(t=>targetOption(t,
      [step(a,actor,{stage:"target",target:t.seat})])),true);
    return;
  }
  if(!targets.some(t=>t.seat===target))throw Error("Expired attack target");
  const face=a.offer[3],card=g.scenario.cards.findIndex(c=>c.name===face);
  if(card<0)throw Error("Unknown offered face");
  (g.collectionNotes??=[]).push({id:a.id,actor,seq:g.sequence,branch:"",seats:[target],cards:[]});
  enqueueEffects(g,{kind:"launch",use:{actor,target,card,as:face,materials:[]}});
}
export function runCollection(g:Game,e:CollectionStep){
  const a=collectionById(e.id),p=g.players[e.actor];
  if(!a||!p||!ready(g,p,a)||g.prompt)throw Error("Detached collection");
  if(a.collection==="visit"){
    if(e.stage==="start"){
      const live=g.players.filter(t=>t.life==="alive").map(t=>t.seat);
      const remaining=visitSeats(a,live,e.actor,e.first);
      if(!remaining.length)throw Error("Invalid visit order");
      announce(g,a,e.actor,a.cue,[e.first]);
      enqueueEffects(g,step(a,e.actor,{stage:"visit",remaining}));
      return;
    }
    if(e.stage==="visit")return nextVisit(g,a,e.actor,e.remaining);
    if(e.stage==="show")return revealCard(g,a,p,e.remaining,e.card);
  }else if(g.turn.flags.includes(a.key)){
    if(e.stage==="pay")return collectPrice(g,a,p,e.cost,e.selected);
    if(e.stage==="offer")return offerAttack(g,a,p);
    if(e.stage==="target")return offerAttack(g,a,p,e.target);
  }
  throw Error("Wrong collection stage");
}
