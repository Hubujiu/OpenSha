import {asking} from "./phase-offer.ts";
import {discardingGift} from "./gift-phase.ts";
import {refundById,refundFor} from "../skill-dsl/refund-book.ts";
import {recipientAllowed,refundAvailable,returnDebt,rewardsDraw,singleBatch} from "../skill-dsl/refunds.ts";
import {visible} from "../intent.ts";
import {deck,hand,trash} from "../movement.ts";
import type {Command,Frame} from "../kernel.ts";

const natural=(x:number)=>Number.isSafeInteger(x)&&x>=0;
const same=(x:readonly number[],y:readonly number[])=>x.length===y.length&&x.every((n,i)=>y[i]===n);

export function refundFields(s:Frame){
  const w=s.refund;
  const owners=s.people.flatMap((p,i)=>{
    const a=refundFor(p.general);
    return a?[{a,i,enabled:p.life===0&&visible(s,p,i).includes(a.key)}]:[];
  });
  const active=owners.find(v=>v.enabled);
  if(owners.length>1||w.program!==(active?.a.id??0)||w.owner!==(active?active.i+1:0)||
    [w.card,w.initial,w.anchor].some(n=>!natural(n))||w.anchor>s.revision+1||
    (!s.round||!owners.length)&&w.used.length||new Set(w.used).size!==w.used.length||
    w.used.some(i=>!natural(i)||i>=s.people.length))return false;
  const expected=!!active&&s.turn!==0&&refundAvailable(active.a,active.i,s.owner,w.used);
  if(w.eligible!==expected)return false;
  if(w.card)return !!active&&w.eligible&&w.anchor>0&&s.prompt===2&&!asking(s)&&s.phase===4&&
    s.count===2&&w.initial===1&&active.i===s.actor&&s.discard.includes(w.card-1);
  return s.prompt===4&&active&&recipientAllowed(active.a,active.i,s.owner)?
    w.initial>=s.count&&w.anchor>0&&w.initial-s.count===s.revision+1-w.anchor:
    w.initial===0&&w.anchor===0;
}
export function recipientCredit(s:Frame,t:Frame,c:Command){
  const q=s.refund;
  return same(t.refund.used,s.round!==t.round?[]:q.card&&c.choice===0?[...q.used,s.owner]:q.used);
}
function returned(s:Frame,t:Frame){
  const id=s.refund.card-1,first=t.transfers[0],a=refundById(s.refund.program);
  if(!a||t.turn!==s.turn||t.owner!==s.owner||t.actor!==s.owner||t.phase!==4||t.prompt!==4||
    t.refund.eligible||first?.id!==id||first.src!==trash||first.dst!==hand(s.owner)||first.bottom)return false;
  const available=s.draw.length>0||s.discard.some(i=>i!==id);
  const draws=t.transfers.filter(m=>m.src===deck&&m.dst===hand(s.actor));
  return t.count===returnDebt(a,s.actor===s.owner,available)&&
    draws.length===Number(rewardsDraw(a)&&available)&&
    t.transfers.slice(1).every(m=>!m.bottom&&rewardsDraw(a)&&
      (m.src===trash&&m.dst===deck||m.src===deck&&m.dst===hand(s.actor)))&&
    same(t.people[s.owner].hand,[...s.people[s.owner].hand,id,...(s.owner===s.actor?draws.map(m=>m.id):[])]);
}
export function physicalRefund(s:Frame,c:Command,id:number,dst:number){
  return !!s.refund.card&&s.refund.eligible&&s.refund.owner===s.actor+1&&
    refundFor(s.people[s.actor]?.general)?.id===s.refund.program&&
    s.prompt===2&&s.phase===4&&c.kind===0&&c.choice===0&&id===s.refund.card-1&&dst===hand(s.owner);
}
export function refundTransition(s:Frame,t:Frame,c:Command):"invalid"|"settled"|"ordinary"{
  const q=s.refund,r=t.refund,past=t.turn>s.turn||t.turn===s.turn&&t.phase>4;
  if(!refundFields(s)||!refundFields(t)||!recipientCredit(s,t,c))return "invalid";
  if(t.prompt===4&&r.anchor){
    const continuing=s.prompt===4&&s.turn===t.turn;
    if(r.initial!==(continuing?q.initial:t.count)||r.anchor!==(continuing?q.anchor:t.revision+1))return "invalid";
  }
  if(q.card){
    if(!q.eligible||s.prompt!==2||s.phase!==4||c.kind!==0||r.card)return "invalid";
    const ok=c.choice===1?past:c.choice===0&&returned(s,t);
    return ok?"settled":"invalid";
  }
  if(r.card){
    const id=c.costs[0],m=t.transfers[0],a=refundById(q.program);
    const ok=!!a&&s.prompt===4&&c.kind===5&&s.count===1&&q.eligible&&singleBatch(a,q.initial,1,0)&&
      t.turn===s.turn&&t.owner===s.owner&&r.program===q.program&&r.owner===q.owner&&r.eligible&&
      r.initial===1&&r.anchor===q.anchor&&r.card===id+1&&t.prompt===2&&t.phase===4&&
      t.transfers.length===1&&m.id===id&&m.src===hand(s.owner)&&m.dst===trash&&!m.bottom&&
      same(t.people[s.owner].hand,s.people[s.actor].hand.filter(i=>i!==id));
    return ok?"settled":"invalid";
  }
  if(s.prompt===4&&s.count===1&&q.initial===1&&q.eligible)return "invalid";
  if((c.kind===4||asking(s)||s.prompt===4||discardingGift(s))&&!past&&q.eligible!==r.eligible)return "invalid";
  return "ordinary";
}
