// #60 b27aeb58, 3120@26745. Reuse the same seat and ownership contract.
import type {Window,Seat} from "../engine/abilities/kuai-binding.ts";
import {owns,ownPlay} from "../engine/abilities/kuai-binding.ts";
export const guan="msgs-3120-classic";
const skill=(versionKey:string,id:string,title:string)=>({versionKey,id,title,key:versionKey+"/"+id});
export const zhengrong=skill(guan,"sk-3121","征荣"),hongju=skill(guan,"sk-3122","鸿举"),qingce=skill(guan,"sk-3123","清侧");
export const guanHero={versionKey:guan,name:"毌丘俭",hp:4,revision:26745,skills:[zhengrong,hongju]} as const;
const legal=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const unique=(ids:readonly number[])=>ids.length===new Set(ids).size;
export function tallyHonor(w:Window,count:number,targets:readonly number[]){
  if(!ownPlay(w,zhengrong)||!legal(count)||!targets.some(t=>t!==w.owner))return {count,grant:false};
  const next=count+1;return {count:next,grant:next%2===0};
}
export function honorTargets(w:Window,people:readonly Seat[]){
  return owns(w,zhengrong)?people.filter(p=>p.alive&&p.seat!==w.owner&&p.hand.length+p.equipment.length>0).map(p=>p.seat):[];
}
export function honorCard(w:Window,target:Seat,index:number){
  const ids=[...target.hand,...target.equipment];
  return owns(w,zhengrong)&&target.alive&&target.seat!==w.owner&&legal(index)&&index<ids.length&&unique(ids)?ids[index]:null;
}
export function awaken(w:Window,fields:readonly number[],dead:number,spent:boolean){
  return owns(w,hongju)&&w.phase==="prepare"&&w.actor===w.owner&&!spent&&legal(dead)&&dead>0&&fields.length>=3&&unique(fields)?fields.length:0;
}
export function exchangeHonor(fields:readonly number[],hand:readonly number[],given:readonly number[],taken:readonly number[]){
  if(given.length!==taken.length||!unique([...given,...taken])||given.some(x=>!hand.includes(x))||taken.some(x=>!fields.includes(x)))return null;
  return {hand:[...hand.filter(x=>!given.includes(x)),...taken],fields:[...fields.filter(x=>!taken.includes(x)),...given]};
}
export function clearHonor(w:Window,fields:readonly number[],spent:boolean,card:number,target:Seat,discard:number,revision:number){
  return ownPlay(w,qingce)&&spent&&revision===w.revision&&fields.includes(card)&&target.alive&&
    [...target.equipment,...target.delays??[]].includes(discard)&&card!==discard;
}
