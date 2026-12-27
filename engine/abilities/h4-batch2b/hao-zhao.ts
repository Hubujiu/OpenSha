import {natural,ownPhase,owns,skill} from "./context.ts";
import type {Window} from "./context.ts";
export const zhengu=skill("msgs-2611-classic","sk-2649","镇骨");
export type Seat = Readonly<{seat:number;alive:boolean;handCount:number}>;
export function targets(w:Window,people:readonly Seat[]){
  return ownPhase(w,zhengu,"end")?people.filter(p=>p.seat!==w.owner&&p.alive&&natural(p.seat)).map(p=>p.seat):[];
}
// Limit applies to drawing only. A target above five must not be made
// to discard below the owner's count merely because the owner exceeds five.
export function equalize(owner:number,target:number){
  if(!natural(owner)||!natural(target))throw Error("Invalid hand counts");
  return target>owner?owner-target:Math.max(0,Math.min(5,owner)-target);
}
export type Order=Readonly<{owner:number;target:number;turn:number;ownResolved:boolean}>;
export function choose(w:Window,people:readonly Seat[],target:number,turn:number,revision:number):Order|null{
  return revision===w.revision&&natural(turn)&&targets(w,people).includes(target)?
    {owner:w.owner,target,turn,ownResolved:false}:null;
}
export function resolve(w:Window,order:Order,endSeat:number,endTurn:number,people:readonly Seat[]){
  const self=people.find(p=>p.seat===order.owner),target=people.find(p=>p.seat===order.target);
  const invalid=!owns(w,zhengu)||order.owner!==w.owner||!self?.alive||!target?.alive;
  if(invalid)return {delta:0,order:null};
  if(!order.ownResolved&&endSeat===order.owner&&endTurn===order.turn)
    return {delta:equalize(self.handCount,target.handCount),order:{...order,ownResolved:true}};
  if(order.ownResolved&&endSeat===order.target&&endTurn>order.turn)
    return {delta:equalize(self.handCount,target.handCount),order:null};
  return {delta:0,order};
}
