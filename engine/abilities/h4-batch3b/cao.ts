import {natural,owns,ownPhase,skill} from "./context.ts";
import {hand as handZone,trash} from "../../movement.ts";
import type {Transfer} from "../../movement.ts";
import type {Window} from "./context.ts";
export const jian=skill("msgs-4647-classic","sk-4644","奸雄");
export const qing=skill("msgs-4647-classic","sk-4645","清正");
export const hu=skill("msgs-4647-classic","sk-4646","护驾");
export type Marks=0|1|2;
const marks=(n:number):n is Marks=>n===0||n===1||n===2;
export function initial(w:Window,amount:number):Marks|null{
  return ownPhase(w,jian,"deal")&&marks(amount)?amount:null;
}
export type Injury=Readonly<{victim:number;source:number|null;revision:number;amount:number;physical:readonly number[]}>;
export function recoverChoices(w:Window,n:number,d:Injury,resolving:readonly number[]){
  if(!owns(w,jian)||w.owner!==d.victim||w.revision!==d.revision||!marks(n)||!natural(d.amount)||d.amount===0||
    new Set(d.physical).size!==d.physical.length)return null;
  return {obtain:d.physical.filter(id=>resolving.includes(id)),draw:n===0?[0]:Array.from({length:n},(_,i)=>i+1),remove:n>0};
}
export function settleRecovery(w:Window,n:number,d:Injury,resolving:readonly number[],chosen:number,remove:boolean){
  const offer=recoverChoices(w,n,d,resolving);
  return offer&&offer.draw.includes(chosen)&&(!remove||offer.remove)?{...offer,draw:chosen,next:n-Number(remove)}:null;
}
export type Face=Readonly<{id:number;suit:string}>;
const suits=new Set(["♠","♥","♣","♦"]);
const valid=(cards:readonly Face[])=>cards.every(c=>natural(c.id)&&suits.has(c.suit))&&new Set(cards.map(c=>c.id)).size===cards.length;
export function qingCost(w:Window,n:number,hand:readonly Face[],chosen:readonly string[]){
  if(!ownPhase(w,qing,"playStart")||!marks(n)||!valid(hand)||chosen.length!==3-n||
    new Set(chosen).size!==chosen.length||chosen.some(s=>!hand.some(c=>c.suit===s)))return null;
  return hand.filter(c=>chosen.includes(c.suit)).map(c=>c.id);
}
export type QingPayment=Readonly<{actor:number;revision:number;phaseSerial:number;cost:readonly number[]}>;
export function beginQing(w:Window,n:number,hand:readonly Face[],chosen:readonly string[]):QingPayment|null{
  const cost=qingCost(w,n,hand,chosen);
  return cost?{actor:w.owner,revision:w.revision,phaseSerial:w.phaseSerial,cost}:null;
}
export function confirmQing(w:Window,p:QingPayment,transfers:readonly Transfer[]){
  return ownPhase(w,qing,"playStart")&&w.owner===p.actor&&w.phaseSerial===p.phaseSerial&&w.revision>=p.revision&&
    p.cost.length===transfers.length&&new Set(p.cost).size===p.cost.length&&p.cost.every(id=>
      transfers.some(t=>t.id===id&&t.src===handZone(p.actor)&&t.dst===trash))?p.cost.slice():null;
}
export function qingEffect(w:Window,n:number,paid:readonly number[],other:number,hand:readonly Face[],suit:string,gain:boolean){
  if(!ownPhase(w,qing,"playStart")||!marks(n)||other===w.owner||!natural(other)||!valid(hand)||
    !paid.length||new Set(paid).size!==paid.length||paid.some(id=>!natural(id))||
    !hand.some(c=>c.suit===suit)||gain&&(n===2||!owns(w,jian)))return null;
  const discard=hand.filter(c=>c.suit===suit).map(c=>c.id);
  return {discard,damage:discard.length<paid.length?1:0,next:n+Number(gain)};
}
export function redirect(w:Window,round:number,spent:number|null,role:string,d:Injury,targets:readonly {seat:number;life:string;faction:string}[],target:number){
  if(!owns(w,hu)||role!=="lord"||!natural(round)||round<1||spent===round||w.owner!==d.victim||
    w.revision!==d.revision||!natural(d.amount)||d.amount===0||!targets.some(t=>t.seat===target&&target!==w.owner&&t.life==="alive"&&t.faction==="魏"))return null;
  return {injury:{...d,victim:target},spent:round};
}
