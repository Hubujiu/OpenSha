import {recordFor} from "../skill-dsl/record-book.ts";
import type {Frame,Command} from "../kernel.ts";
import {catalog} from "../generated.ts";
import {hand,gear,table,trash} from "../movement.ts";
const version=recordFor("actualDamage")!.versionKey,same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b),unique=(xs:number[])=>new Set(xs).size===xs.length;
const pool=(s:Frame,t:number)=>[...s.people[t].hand,...s.people[t].equipment];
const scope=(s:Frame)=>s.revision!==0&&s.people.some(p=>p.general===version)||(!s.pilot.yangDamage.length&&!s.pilot.yangClosed.length&&!s.pilot.yangReceipt.length&&!s.pilot.yangOpen.length&&!s.pilot.yangEquipment.length&&s.pilot.tag!=="yangBorrow"&&s.pilot.yangMenuHit===0&&s.pilot.yangRng===0&&!s.pilot.yangTargets.length);
const menu=(s:Frame)=>{
 const x=s.pilot,h=x.yangDamage.find(h=>h.seq===x.yangMenuHit);
 if(!unique(x.yangOpen)||!same(x.yangOpen,[...x.yangOpen].sort((a,b)=>a-b))||x.yangOpen.some(id=>x.yangClosed.includes(id)||!x.yangDamage.some(h=>h.seq===id)))return false;
 if(x.tag!=="yangBorrow")return x.yangMenuHit===0&&x.yangRng===0&&!x.yangTargets.length;
 if(!h||!x.yangOpen.includes(h.seq)||s.book.some(r=>r.point==="@canGain")||s.actor!==h.actor||s.prompt!==2||s.people[h.actor]?.general!==version||s.people[h.actor].life!==0||
    x.yangClosed.includes(h.seq)||!Number.isSafeInteger(x.yangRng)||x.yangRng<0||x.yangRng>=4294967296)return false;
 const targets=s.people.flatMap((p,i)=>p.life===0&&i!==h.actor&&i+1!==h.source&&pool(s,i).length?[i+1]:[]);
 return targets.length>0&&same(x.yangTargets,[...targets,0])&&s.count===x.yangTargets.length;
};
function equipment(s:Frame,t:Frame){
 const p=s.pilot,q=t.pilot,entries=[...p.yangEquipment,...q.yangReceipt.filter(r=>r.equip).map(r=>({seq:r.seq,actor:r.actor,card:r.card-1}))];
 if(!unique(entries.map(x=>x.card))||entries.some(x=>!catalog[x.card]?.[4]||t.people[x.actor]?.general!==version))return false;
 const left=[];
 for(const x of entries){
   const exit=t.transfers.find(m=>m.id===x.card&&m.src===table);
   if(exit){
     if(exit.dst!==gear(x.actor)&&!(exit.dst===trash&&(t.people[x.actor].life===2||t.result!==0)))return false;
   }else{
     if(!t.resolving.includes(x.card))return false;
     left.push(x);
   }
 }
 return (t.result===0||left.length===0)&&same(q.yangEquipment,left);
}
export function yangBorrowMatches(s:Frame,t:Frame,c:Command){
 const p=s.pilot,q=t.pilot;
 if(!scope(s)||!scope(t)||!equipment(s,t)||!menu(s)||!menu(t)||!same(q.yangDamage.slice(0,p.yangDamage.length),p.yangDamage)||!unique(q.yangDamage.map(h=>h.seq)))return false;
 const added=q.yangDamage.slice(p.yangDamage.length);
 if(added.some((h,i)=>h.seq<=(i?added[i-1].seq:p.yangDamage.at(-1)?.seq??0)||h.revision!==t.revision||h.source<0||h.source>t.people.length||
   t.people[h.actor]?.general!==version||h.amount<=0||t.people[h.actor].changes[h.index]?.kind!==0||t.people[h.actor].changes[h.index]?.amount!==h.amount))return false;
 if(q.yangOpen.some(id=>!p.yangOpen.includes(id)&&!added.some(h=>h.seq===id)))return false;
 const expected=t.people.flatMap((a,i)=>a.general===version?a.changes.flatMap((d,j)=>d.kind===0?[i+"/"+j]:[]):[]);
 if(!same(added.map(h=>h.actor+"/"+h.index).sort(),expected.sort()))return false;
 if(p.tag!=="yangBorrow")return same(q.yangClosed,p.yangClosed)&&q.yangReceipt.length===0;
 const h=p.yangDamage.find(h=>h.seq===p.yangMenuHit),target=p.yangTargets[c.choice],r=q.yangReceipt[0];
 if(!h||target===undefined||!r||c.kind!==0||q.yangReceipt.length!==1||r.seq!==h.seq||r.actor!==h.actor||r.target!==target||
    !same(q.yangClosed,[...p.yangClosed,h.seq]))return false;
 if(target===0)return r.card===0&&r.rngBefore===0&&r.rngAfter===0&&!r.equip;
 const rng=(Math.imul(1664525,p.yangRng)+1013904223)>>>0,cards=pool(s,target-1),card=cards[Math.floor(rng/4294967296*cards.length)];
 if(card===undefined||r.card!==card+1||r.rngBefore!==p.yangRng||r.rngAfter!==rng)return false;
 const src=s.people[target-1].hand.includes(card)?hand(target-1):gear(target-1);
 const at=t.transfers.findIndex(m=>m.id===card&&m.src===src&&m.dst===hand(h.actor)&&!m.bottom);
 if(at<0)return false;
 return r.equip===t.transfers.slice(at+1).some(m=>m.id===card&&m.src===hand(h.actor)&&m.dst===table);
}
