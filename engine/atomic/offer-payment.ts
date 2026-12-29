import type {Command,Frame} from "../kernel.ts";
import type {Offer} from "../skill-dsl/offers.ts";
import type {OfferTicket} from "./offers.ts";
import {offerAt,offerCharge,offerSettlement} from "../skill-dsl/offer-book.ts";
import {catalog} from "../generated.ts";
import {discardableCards,visible} from "../intent.ts";
import {intervened} from "../impact.ts";
import {hand,deck,trash} from "../movement.ts";
import {discardRoute,paidPrefix,orderedDraws} from "./physical-cost.ts";

type Window=NonNullable<Frame["pilot"]["offer"]>;

const tags={price:"costOffer",reply:"costOffer-reply"} as const;
export const paymentTag=(stage:"pay"|"reply")=>tags[stage==="pay"?"price":"reply"];
const equal=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((x,i)=>x===b[i]);
const ticket=(s:Frame,source:number,cost:number):OfferTicket=>({source,target:s.owner,turn:s.turn,cost});
const sameTicket=(a:OfferTicket,b:OfferTicket)=>a.source===b.source&&a.target===b.target&&a.turn===b.turn&&a.cost===b.cost;
const plan=(s:Frame,source:number)=>offerAt("otherEnd",s.people[source]?.general);
const families=["基本","锦囊","延时","装备"] as const;
const face=(id:number)=>({name:catalog[id][0],family:families[catalog[id][1]]});
const matches=(a:Offer,stage:"price"|"reply",id:number)=>!!catalog[id]&&offerCharge(a,stage,face(id));
function available(s:Frame,a:Offer,source:number){
  const p=s.people[source],t=s.people[s.owner];
  return !!p&&!!t&&a.when==="otherEnd"&&a.target==="active"&&p.general===a.versionKey&&
    visible(s,p,source).includes(a.key)&&!s.pilot.silenced?.includes(source)&&
    s.phase===5&&source!==s.owner&&p.life===0&&t.life===0&&!t.edits.some(e=>e.kind===2);
}
export function paymentPool(s:Frame,a:Offer,i:number,stage:"price"|"reply"){
  const p=s.people[i];
  const ids=stage==="price"?p.hand:[...p.hand,...p.equipment];
  return discardableCards(s,i,i,ids.filter(id=>matches(a,stage,id)));
}

// The generic offer window carries the identifier and ordered option codes.
// Validate the independently projected physical menu and pending charge too.
export function paymentMenu(s:Frame,a:Offer,w:Window){
  const {stage,owner,target,paid}=w,p=s.pilot;
  if(w.id!==a.id||!available(s,a,owner)||target!==s.owner+1||s.prompt!==2||
    stage!=="price"&&stage!=="reply"||p.tag!==tags[stage]||p.paidEquipment!==undefined)return;
  if(stage==="price"){
    if(p.offerCosts.length||paid.length||s.actor!==owner)return;
  }else{
    if(s.actor!==s.owner||p.offerCosts.length!==1||paid.length!==1||!matches(a,"price",paid[0])||
      !sameTicket(p.offerCosts[0],ticket(s,owner,paid[0]))||!s.discard.includes(paid[0]))return;
  }
  const ids=paymentPool(s,a,stage==="price"?owner:s.owner,stage);
  if(ids.length&&equal(ids,p.paymentChoices))return [...ids.map(id=>id+1),0];
}

function valid(s:Frame){
  const p=s.pilot,w=p.offer;
  if(p.offerCosts.length>1||p.offerOutcomes.length>1||p.offerOutcomes.some(r=>
    !plan(s,r.source)||r.target===r.source||!s.people[r.target]||![1,2].includes(r.branch)))return false;
  if(p.tag===tags.price||p.tag===tags.reply){
    if(!w)return false;
    const a=plan(s,w.owner),menu=a&&paymentMenu(s,a,w);
    return !!menu&&s.count===menu.length&&equal(w.menu,menu);
  }
  if(w&&plan(s,w.owner)?.id===w.id||p.paymentChoices.length)return false;
  if(p.paidEquipment===undefined)return !p.offerCosts.length;
  const q=p.offerCosts[0],a=q&&plan(s,q.source),id=p.paidEquipment-1;
  return !!a&&s.prompt===2&&available(s,a,q.source)&&q.target===s.owner&&q.turn===s.turn&&
    matches(a,"price",q.cost)&&matches(a,"reply",id)&&s.discard.includes(id)&&!p.offerOutcomes.length;
}

function settlement(s:Frame,t:Frame,q:OfferTicket,answer?:number){
  const a=plan(s,q.source),p=t.pilot,r=p.offerOutcomes[0];
  if(!a||!r||!sameTicket(q,r)||p.offerCosts.length||p.tag===tags.reply||r.hitIndex!==0)return false;
  const op=offerSettlement(a,answer===undefined);
  if(!op)return false;
  if(op[0]==="damage"){
    const h=t.people[q.target]?.changes[r.hitIndex];
    return answer===undefined&&r.branch===2&&r.gear===0&&r.drawStart===0&&r.drawEnd===0&&r.drawAvailable===0&&r.drawn===0&&
      (h?.kind===0&&h.amount===op[1]||intervened(t,q.source,q.target,op[1]));
  }
  if(answer===undefined||r.branch!==1||r.gear!==answer+1)return false;
  const charge=discardRoute(s.people[q.target],q.target,answer),deferred=s.pilot.paidEquipment!==undefined;
  if(!deferred&&(!paidPrefix(t,charge)||r.drawStart<charge.length))return false;
  const beneficiary=op[1]==="source"?q.source:q.target;
  const inPile=(i:number)=>Number(i===deck||i===trash);
  const n=s.draw.length+s.discard.length+t.transfers.slice(0,r.drawStart).reduce((n,m)=>n+inPile(m.dst)-inPile(m.src),0);
  const span=t.transfers.slice(r.drawStart,r.drawEnd);
  return r.drawEnd>=r.drawStart&&r.drawEnd<=t.transfers.length&&r.drawStart>=0&&n>=0&&
    r.drawAvailable===n&&r.drawn===Math.min(n,op[2])&&
    orderedDraws(t,Array<number>(r.drawn).fill(beneficiary),r.drawStart)&&
    span.filter(m=>m.src===deck).length===r.drawn&&span.every(m=>!m.bottom&&
      (m.src===trash&&m.dst===deck||m.src===deck&&m.dst===hand(beneficiary)));
}

function due(s:Frame){
  return s.people.findIndex((_,i)=>{
    const a=plan(s,i);
    return !!a&&available(s,a,i)&&paymentPool(s,a,i,"price").length>0;
  });
}
export function paymentStep(s:Frame,t:Frame,c:Command){
  if(!valid(s)||!valid(t))return false;
  const p=s.pilot,q=t.pilot,ask=p.tag===tags.price,reply=p.tag===tags.reply;
  const entered=t.ticks.some(k=>k.kind===2&&k.value===5);
  if(q.tag===tags.price&&(!entered||(ask||reply)&&s.turn===t.turn||due(t)!==t.actor))return false;
  if(!ask&&!reply&&entered&&t.prompt!==0&&due(t)!==-1&&q.tag!==tags.price)return false;
  if(p.paidEquipment!==undefined){
    if(q.paidEquipment!==undefined)return p.paidEquipment===q.paidEquipment&&sameTicket(p.offerCosts[0],q.offerCosts[0]);
    return settlement(s,t,p.offerCosts[0],p.paidEquipment-1);
  }
  if(!ask&&!reply)return q.tag!==tags.reply&&!q.offerCosts.length&&!q.offerOutcomes.length;
  if(c.kind!==0||!Number.isSafeInteger(c.choice)||c.choice<0||c.choice>p.paymentChoices.length)return false;
  const selected=p.paymentChoices[c.choice];
  if(ask){
    if(selected===undefined)return q.tag!==tags.reply&&!q.offerCosts.length&&!q.offerOutcomes.length&&
      !(t.transfers[0]?.src===hand(s.actor)&&t.transfers[0]?.dst===trash);
    const bill=discardRoute(s.people[s.actor],s.actor,selected);
    if(!paidPrefix(t,bill))return false;
    const receipt=ticket(s,s.actor,selected),a=plan(s,s.actor)!;
    if(!paymentPool(s,a,s.owner,"reply").length)return settlement(s,t,receipt);
    return q.tag===tags.reply&&t.actor===s.owner&&t.owner===s.owner&&s.turn===t.turn&&
      t.transfers.length===bill.length&&sameTicket(receipt,q.offerCosts[0])&&!q.offerOutcomes.length;
  }
  if(q.paidEquipment!==undefined)return selected!==undefined&&q.paidEquipment===selected+1&&
    sameTicket(p.offerCosts[0],q.offerCosts[0])&&paidPrefix(t,discardRoute(s.people[s.owner],s.owner,selected));
  return settlement(s,t,p.offerCosts[0],selected);
}
