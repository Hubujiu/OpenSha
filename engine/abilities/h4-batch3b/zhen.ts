import {natural,ownPhase,owns,skill} from "./context.ts";
import type {Window} from "./context.ts";
export const luo=skill("msgs-12405-classic","sk-12406","洛神");
export const qingguo=skill("msgs-12405-classic","sk-12407","倾国");
export type Seat=Readonly<{seat:number;alive:boolean;hand:readonly number[]}>;
export type Face=Readonly<{id:number;color:"red"|"black"}>;
export type Sequence=Readonly<{owner:number;turn:number;seats:readonly number[];index:number;exempt:readonly number[]}>;
export function choose(w:Window,turn:number,seats:readonly Seat[],start:number):Sequence|null{
  if(!ownPhase(w,luo,"prepare")||!natural(turn)||!seats.every(p=>natural(p.seat))||
    new Set(seats.map(p=>p.seat)).size!==seats.length)return null;
  const live=seats.filter(p=>p.alive),i=live.findIndex(p=>p.seat===start);
  if(i<0||!live.some(p=>p.seat===w.owner))return null;
  const order=[...live.slice(i),...live.slice(0,i)].filter(p=>p.seat!==w.owner).slice(0,Math.ceil(live.length/2));
  return order.length?{owner:w.owner,turn,seats:order.map(p=>p.seat),index:0,exempt:[]}:null;
}
export function reveal(w:Window,s:Sequence,turn:number,seats:readonly Seat[],card:Face|null){
  if(!ownPhase(w,luo,"prepare")||w.owner!==s.owner||turn!==s.turn)return null;
  const p=seats.find(p=>p.seat===s.seats[s.index]);
  if(!p)return null;
  if(!p.alive||!p.hand.length)return card===null?{kind:"skip",target:p.seat,state:{...s,index:s.index+1}}:null;
  if(card===null||!p.hand.includes(card.id)||!(card.color==="red"||card.color==="black"))return null;
  const black=card.color==="black";
  return {kind:black?"obtain":"discard",target:p.seat,card:card.id,state:{...s,index:s.index+1,exempt:black?[...new Set([...s.exempt,card.id])]:s.exempt}};
}
export function retain(s:Sequence,turn:number,hand:readonly number[],departed:readonly number[]){
  return {...s,exempt:turn===s.turn?s.exempt.filter(id=>hand.includes(id)&&!departed.includes(id)):[]};
}
export function effectiveHand(w:Window,s:Sequence,turn:number,hand:readonly number[]){
  return hand.length-(owns(w,luo)&&w.owner===s.owner&&turn===s.turn?hand.filter(id=>s.exempt.includes(id)).length:0);
}
export function dodge(w:Window,hand:readonly number[],card:Face,demand:string){
  return owns(w,qingguo)&&demand==="闪"&&card.color==="black"&&hand.includes(card.id)?{card:card.id,as:"闪",source:qingguo.key}:null;
}
