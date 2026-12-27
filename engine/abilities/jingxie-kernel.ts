import type {Frame,Command} from "../kernel.ts";
import {roster} from "../generated.ts";
import {loadPack} from "../ruleset/pack.ts";
const ownerKey="msgs-2457-classic",skillKey=ownerKey+"/sk-2458";
const crossbowIds=[135,136] as const;
const ids=(s:Frame)=>s.jingxie.vineEnabled?[135,136,148,149,150,151,152,153]:s.jingxie.lionEnabled?[135,136,148,149,150,153]:s.jingxie.baguaEnabled?[135,136,148,149,150]:s.jingxie.shieldEnabled?[135,136,150]:crossbowIds;
const baseBook=JSON.stringify(loadPack(true).rules);
const nat=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const legacy=new Set<string>(roster.map(p=>p.name));
function standard(s:Frame){return s.people.length===5&&JSON.stringify(s.book)===baseBook&&s.people.filter(p=>p.general===ownerKey).length===1&&s.people.every(p=>p.general===ownerKey||legacy.has(p.general));}
export function frameJingxieChoices(s:Frame):number[]{
 const p=s.people[s.actor];if(!standard(s)||s.turn===0||s.phase!==3||s.result!==0||s.actor!==s.owner||p?.general!==ownerKey||p.life!==0)return [];
 return ids(s).filter(id=>(p.hand.includes(id)||p.equipment.includes(id))&&!s.jingxie.issued.some(x=>x.card===id));
}
export function frameCrossbowRange(s:Frame,id:number|undefined,printed:number){return id!==undefined&&crossbowIds.some(x=>x===id)&&s.jingxie.issued.some(e=>e.card===id)?3:printed;}
const armors=[148,149,150,151,152,153];
function rescueChoices(s:Frame){
 const p=s.people[s.actor];
 if(!s.jingxie.rescueEnabled||!standard(s)||s.turn===0||s.result!==0||p?.general!==ownerKey||p.life!==1||p.hp>0||!p.pending)return [];
 return armors.filter(id=>p.hand.includes(id)||p.equipment.includes(id));
}
function rescueValid(s:Frame){
 const x=s.jingxie,a=x.rescueOffer;
 if(x.rescueEnabled!==undefined&&x.rescueEnabled!==true)return false;
 if(!x.rescueEnabled)return a===undefined;
 if(!x.vineEnabled||!Array.isArray(a))return false;
 return !a.length||s.prompt===2&&!s.keji&&s.count===a.length+1&&same(a,rescueChoices(s));
}
export function validJingxieFrame(s:Frame){
 const x=s.jingxie;if(!x||!Array.isArray(x.issued)||!Array.isArray(x.offer)||(x.shieldEnabled!==undefined&&x.shieldEnabled!==true)||(x.baguaEnabled!==undefined&&x.baguaEnabled!==true)||(x.lionEnabled!==undefined&&x.lionEnabled!==true)||(x.vineEnabled!==undefined&&x.vineEnabled!==true)||(x.vineEnabled&&!x.lionEnabled)||(x.lionEnabled&&!x.baguaEnabled)||(x.baguaEnabled&&!x.shieldEnabled))return false;
 if(!rescueValid(s))return false;
 if(!x.issued.length&&!x.offer.length)return true;
 if(s.revision===0||!standard(s))return false;
 if(!x.issued.every((e,i)=>ids(s).some(id=>id===e.card)&&nat(e.issuer)&&s.people[e.issuer]?.general===ownerKey&&nat(e.stamp)&&e.stamp>0&&e.stamp<=s.revision&&(i===0||x.issued[i-1].card<e.card)))return false;
 return !x.offer.length||s.prompt===2&&!s.keji&&s.count===x.offer.length+1&&same(x.offer,frameJingxieChoices(s));
}
function quiet(s:Frame,t:Frame){return t.jingxie.shieldEnabled===s.jingxie.shieldEnabled&&t.jingxie.baguaEnabled===s.jingxie.baguaEnabled&&t.jingxie.lionEnabled===s.jingxie.lionEnabled&&t.jingxie.vineEnabled===s.jingxie.vineEnabled&&t.jingxie.rescueEnabled===s.jingxie.rescueEnabled&&t.turn===s.turn&&t.phase===3&&t.owner===s.owner&&t.actor===s.actor&&t.result===s.result&&
 !t.transfers.length&&!t.ticks.length&&same(s.usage,t.usage)&&same(s.flags,t.flags)&&same(s.draw,t.draw)&&same(s.discard,t.discard)&&
 same(t.people,s.people.map(p=>({...p,changes:[],edits:[]})));}
/** Independently check link receipts when an issued exact Vine remains
 * installed throughout the decision. In the sealed non-training trial,
 * an unchanged physical holder cannot enter linked state. The full live
 * status reducer additionally handles changes within a movement decision. */
export function checkVineEntry(s:Frame,t:Frame){
 if(!s.jingxie.vineEnabled)return true;
 return s.people.every((p,i)=>{
  const q=t.people[i];if(!q)return false;
  const stable=s.jingxie.issued.some(e=>(e.card===151||e.card===152)&&p.equipment.includes(e.card)&&q.equipment.includes(e.card)&&!t.transfers.some(m=>m.id===e.card));
  if(!stable)return true;
  let linked=p.status.linked;
  for(const e of q.edits){
   if(e.kind===0){if(!linked)return false;linked=false;}
   else if(e.kind===1)linked=false;
  }
  return true;
 });
}

/** One actual decision boundary: exact selected own armor moves to the
 * discard zone, before the recast draw. Existing installed Lion loss draws
 * are additional and only apply to the actual upgraded physical 153. */
export function recastPaid(s:Frame,t:Frame,id:number){
 const p=s.people[s.actor],q=t.people[s.actor];
 if(!p||!q||p.life!==1||p.hp>0||q.life!==0||q.hp!==1||q.cap!==p.cap||!armors.includes(id)||!p.hand.includes(id)&&!p.equipment.includes(id))return false;
 const from=p.hand.includes(id)?3+4*s.actor:4+4*s.actor,hand=3+4*s.actor;
 const pay=(m:Frame["transfers"][number])=>m.id===id&&m.src===from&&m.dst===1;
 const draw=(m:Frame["transfers"][number])=>m.src===0&&m.dst===hand;
 const i=t.transfers.findIndex(pay),expected=id===153&&from!==hand&&s.jingxie.issued.some(e=>e.card===153)?3:1;
 return i>=0&&t.transfers.filter(pay).length===1&&t.transfers.filter(draw).length===expected&&t.transfers.slice(i+1).filter(draw).length===expected&&
  q.changes.every(e=>e.kind===2)&&p.hp+q.changes.reduce((n,e)=>n+e.amount,0)===1;
}
function rescueCancelled(s:Frame,t:Frame){
 const p=s.people[s.actor],q=t.people[s.actor],hand=3+4*s.actor,gear=hand+1;
 if(!p||!q||p.life!==1||q.life===0||t.transfers.some(m=>m.src===0&&m.dst===hand))return false;
 // If the ordinary rescue loop is still open, the cancellation itself pays
 // nothing. A real death may clear gear, but cannot award a draw or a heal.
 return q.life===2?!q.changes.some(e=>e.kind===2):q.life===1&&q.hp===p.hp&&q.changes.length===0&&
   !t.transfers.some(m=>(m.src===hand||m.src===gear)&&m.dst===1&&armors.includes(m.id));
}
export function checkDyingRecast(s:Frame,t:Frame,c:Command){
 const a=s.jingxie.rescueOffer??[],b=t.jingxie.rescueOffer??[];
 if(s.jingxie.rescueEnabled!==t.jingxie.rescueEnabled)return false;
 if(!s.jingxie.rescueEnabled)return !a.length&&!b.length;
 if(!a.length)return !b.length||s.people[t.actor]?.life===0&&t.people[t.actor]?.life===1;
 if(b.length||c.kind!==0||c.actor!==s.actor||!nat(c.choice)||c.choice>a.length)return false;
 return c.choice===a.length?rescueCancelled(s,t):recastPaid(s,t,a[c.choice]);
}
function equipmentLedger(x:Frame["jingxie"]){const {rescueOffer:_,...rest}=x;return rest;}

/** Real frame verification: every old command keeps the exact ledger;
 * only a verified selection after a sealed physical choice may append. */
export function checkJingxie(s:Frame,t:Frame,c:Command){
 if(!validJingxieFrame(s)||!validJingxieFrame(t)||!checkVineEntry(s,t)||!checkDyingRecast(s,t,c))return false;
 if(c.kind===1&&c.name===skillKey){
  const chosen=frameJingxieChoices(s);
  return s.prompt===3&&!s.jingxie.offer.length&&chosen.length>0&&quiet(s,t)&&t.prompt===2&&t.count===chosen.length+1&&
    same(t.jingxie.offer,chosen)&&same(t.jingxie.issued,s.jingxie.issued);
 }
 if(s.jingxie.offer.length){
  const i=c.choice,offer=s.jingxie.offer;if(c.kind!==0||i>offer.length||!quiet(s,t)||t.prompt!==3||t.jingxie.offer.length)return false;
  const next=i===offer.length?s.jingxie.issued:[...s.jingxie.issued,{card:offer[i],issuer:s.actor,stamp:t.revision}].sort((a,b)=>a.card-b.card);
  return same(t.jingxie.issued,next);
 }
 return same(equipmentLedger(s.jingxie),equipmentLedger(t.jingxie));
}
