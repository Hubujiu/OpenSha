import type { Game,Player,Effect } from "../../model.ts";
import { receive } from "../../movement.ts";
import { detach,randomIndex } from "../../zones.ts";
import { owned } from "../jobs.ts";
import { pay } from "../payment.ts";
import type { PhaseWindow as Window } from "../../atomic/staged.ts";
import { phaseActive as active } from "../../atomic/staged.ts";

const key="msgs-13237-classic";
type Duel = Window & {spent?:boolean};
type TargetCard = number|"hand";
export type Skips = number[];
// Both choices arrive from sealed seat-specific prompts. No visible pending
// event. Hand access is opaque; only a public equipment/delay ID is accepted.
export function wurong(g:Game,w:Duel,skips:Skips,revision:number,target:number,
  order:"镇压"|"安抚"|null,reply:"反抗"|"归顺"|null,take?:TargetCard){
  const p=g.players[w.actor],q=g.players[target];
  if(!active(g,w,key)||w.spent||revision!==g.revision||q===p||q?.life!=="alive"||
    !order||!reply)return;
  const after:Effect[]=[];
  const hostile=order==="镇压";
  if(reply==="反抗"){
    after.push({kind:"damage",source:hostile?p.seat:null,target:hostile?target:p.seat,
      nature:"normal",damage:1,spread:false},{kind:"draw",actor:p.seat,count:1});
  }else if(hostile){
    const visible=[...Object.values(q.equipment),...q.delays.map(d=>d.card)];
    if(q.hand.length||visible.length){
      if(take===undefined||(take==="hand"?!q.hand.length:!visible.includes(take)))return;
      const c=take==="hand"?q.hand[randomIndex(g,q.hand.length)]:take;
      receive(g,p,c,detach(g,q,c));
    }
    const n=Math.min(2,owned(p).length);
    if(n)after.push({...pay(p.seat,"怃戎",n),to:target});
  }else if(owned(q).length<2){
    if(!skips.includes(target))skips.push(target);
  }else after.push({...pay(target,"怃戎",2),to:p.seat});
  w.spent=true;
  return {branch:hostile?(reply==="反抗"?"strike":"exchange"):
    reply==="反抗"?"wound":after.length?"tribute":"skip",after};
}
export function skipDraw(skips:Skips,seat:number){
  const i=skips.indexOf(seat);
  if(i<0)return false;
  skips.splice(i,1);
  return true;
}
// Mandatory face substitution before both use and response legality.
export function shizhi(versionKey:string,p:Player,name:string){
  return versionKey===key&&p.hp===1&&name==="闪"?"杀":name;
}
