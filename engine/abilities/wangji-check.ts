import type {Frame,Command} from "../kernel.ts";
import {catalog} from "../generated.ts";
import {wang,qizhi} from "./wangji-binding.ts";

// Mirror Kernel.wangLedger. Keep old projections byte-for-byte unchanged.
export function wangLedger(s:Frame,t:Frame,c:Command){
  const a=s.pilot,b=t.pilot;
  if(!t.people.some(p=>p.general===wang))return !b.wangPoint&&!b.wangPeak&&!b.wangUses&&
    !b.wangFunded?.length&&!b.wangOffer?.length&&!b.wangInspect;
  const current=s.people[s.owner]?.general===wang,live=t.people[t.owner]?.general===wang;
  const point=b.wangPoint!,peak=b.wangPeak!,funded=b.wangFunded!,offer=b.wangOffer!;
  if(![point,peak,b.wangUses!,b.wangInspect!].every(n=>Number.isSafeInteger(n)&&n>=0)||
    point>peak||peak>2||!funded||!offer||new Set(funded).size!==funded.length||
    funded.some(i=>!t.people[i]))return false;
  const same=(x:number[],y:number[])=>x.length===y.length&&x.every((n,i)=>n===y[i]);
  const prior=a.wangFunded??[];
  if(c.name===qizhi.key){
    if(t.prompt!==2||t.actor!==s.owner||t.count!==offer.length+1||
      !same(offer,s.people.flatMap((p,i)=>p.life===0&&!prior.includes(i)?[i]:[])))return false;
  }else if(offer.length)return false;
  if(a.wangInspect){
    const j=a.wangInspect-1,id=s.people[j]?.hand[c.choice];
    if(!current||c.actor!==s.owner||c.kind!==0||!prior.includes(j)||id===undefined||
      !t.transfers.some(m=>m.id===id&&m.src===3+4*j&&m.dst===1&&!m.bottom))return false;
  }
  if(a.wangOffer?.length){
    if(!current||s.phase!==3||c.actor!==s.owner||c.kind!==0)return false;
    const i=a.wangOffer[c.choice];
    if(i===undefined){
      if(c.choice!==a.wangOffer.length||!same(funded,prior)||point!==a.wangPoint)return false;
    }else if(point+1!==a.wangPoint||!same(funded,[...prior,i])||
      t.transfers.filter(m=>m.src===0&&m.dst===3+4*i).length!==2)return false;
  }
  if(current && s.turn===t.turn){
    const type=c.name?catalog.find(r=>r[0]===c.name)?.[1]:catalog[c.costs[0]]?.[1];
    const used=c.actor===s.owner&&(c.kind===2&&(type===0||type===1)||
      c.kind===6&&(s.demand===4||s.demand===3||s.borrowUse)||c.kind===0&&s.followUps.includes(c.choice));
    if(b.wangUses!==a.wangUses!+Number(used)||peak!==Math.max(a.wangPeak!,point))return false;
    if(!a.wangOffer?.length&&(!same(funded,prior)||point!==(used&&a.wangUses!%2===1?
      Math.min(2,a.wangPoint!+1):a.wangPoint)))return false;
  }
  if(b.wangInspect&&(!live||t.phase!==3||t.prompt!==2||t.actor!==t.owner||!funded.includes(b.wangInspect-1)))return false;
  if(!current && point!==(s.people.some(p=>p.general===wang)?a.wangPoint:1))return false;
  return !live||s.turn===t.turn||(!funded.length&&peak===point&&b.wangUses===0);
}
