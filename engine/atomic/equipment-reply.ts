import {intervened} from "../impact.ts";
import type {Frame,Command} from "../kernel.ts";
import type {OfferTicket} from "./offers.ts";
import {offerAt} from "../skill-dsl/offer-book.ts";
import {catalog} from "../generated.ts";
const active=(v?:string)=>offerAt("otherEnd",v)?.response==="equipment";
const askTag="costOffer",replyTag="costOffer-reply";
const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const basic=(p:Frame["people"][number])=>p.hand.filter(id=>catalog[id][1]===0);
const gears=(p:Frame["people"][number])=>[...p.hand.filter(id=>catalog[id][1]===3),...p.equipment];
const owner=(s:Frame,source:number,target:number)=>source!==target&&active(s.people[source]?.general)&&s.people[source]?.life===0&&s.people[target]?.life===0&&s.owner===target&&s.phase===5&&!s.pilot.silenced?.includes(source)&&!s.people[target].edits.some(e=>e.kind===2);
const ticket=(s:Frame,source:number,cost:number):OfferTicket=>({source,target:s.owner,turn:s.turn,cost});
const sameTicket=(a:OfferTicket,b:OfferTicket)=>a.source===b.source&&a.target===b.target&&a.turn===b.turn&&a.cost===b.cost;
const move=(id:number,src:number,dst:number)=>({id,src,dst,bottom:false});
function frame(s:Frame){
 const p=s.pilot,tag=p.tag,source=s.people.findIndex(x=>active(x.general));
 if(source<0)return !p.offerCosts.length&&!p.offerOutcomes.length&&!p.paymentChoices.length&&tag!==askTag&&tag!==replyTag;
 if(p.offerOutcomes.length>1||p.offerCosts.length>1)return false;
 if(p.paidEquipment){
   const q=p.offerCosts[0];
   return s.prompt===2&&tag!==askTag&&tag!==replyTag&&!!q&&q.source===source&&q.target===s.owner&&
    q.turn===s.turn&&catalog[q.cost]?.[1]===0&&catalog[p.paidEquipment-1]?.[1]===3&&s.discard.includes(p.paidEquipment-1)&&
    owner(s,source,q.target)&&!p.paymentChoices.length&&!p.offerOutcomes.length;
 }
 if(p.offerOutcomes.some(x=>x.source!==source||x.target===source||!s.people[x.target]||![1,2].includes(x.branch)))return false;
 if(tag===askTag){
   const menu=basic(s.people[source]);return s.actor===source&&owner(s,source,s.owner)&&s.prompt===2&&menu.length>0&&s.count===menu.length+1&&equal(p.paymentChoices,menu)&&!p.offerCosts.length;
 }
 if(tag===replyTag){
   const q=p.offerCosts[0],menu=gears(s.people[s.owner]);
   return !!q&&q.source===source&&q.target===s.owner&&q.turn===s.turn&&catalog[q.cost]?.[1]===0&&s.discard.includes(q.cost)&&owner(s,source,s.owner)&&s.actor===s.owner&&s.prompt===2&&menu.length>0&&s.count===menu.length+1&&equal(p.paymentChoices,menu);
 }
 return !p.offerCosts.length&&!p.paymentChoices.length;
}
function gearPrefix(s:Frame,target:number,id:number){
 const p=s.people[target],held=p.hand.includes(id),stored=!held&&catalog[id][4]==="treasure"?p.storage:[];
 return [...stored.map(card=>move(card,6+4*target,1)),move(id,(held?3:4)+4*target,1)];
}
function outcome(s:Frame,t:Frame,q:OfferTicket,gear:number|null){
 const p=t.pilot,r=p.offerOutcomes[0];if(!r||p.offerOutcomes.length!==1||!sameTicket(q,r)||p.offerCosts.length||p.tag===replyTag)return false;
 if(gear===null)return r.branch===2&&r.gear===0&&r.drawStart===0&&r.drawEnd===0&&r.drawAvailable===0&&r.drawn===0&&r.hitIndex===0&&
   (equal(t.people[q.target]?.changes[r.hitIndex],{kind:0,amount:1})||intervened(t,q.source,q.target,1));
 const prefix=s.pilot.paidEquipment?[]:gearPrefix(s,q.target,gear);
 if(r.branch!==1||r.gear!==gear+1||r.hitIndex!==0||!equal(t.transfers.slice(0,prefix.length),prefix)||r.drawStart<prefix.length||r.drawEnd<r.drawStart||r.drawEnd>t.transfers.length)return false;
 const inPile=(i:number)=>Number(i===0||i===1);
 const available=s.draw.length+s.discard.length+t.transfers.slice(0,r.drawStart).reduce((n,m)=>n+inPile(m.dst)-inPile(m.src),0);
 const span=t.transfers.slice(r.drawStart,r.drawEnd),drawn=span.filter(m=>m.src===0&&m.dst===3+4*q.source&&!m.bottom).length;
 return r.drawAvailable===available&&r.drawn===Number(available>0)&&r.drawn===drawn&&span.every(m=>!m.bottom&&(m.src===1&&m.dst===0||m.src===0&&m.dst===3+4*q.source));
}
export function equipmentMatches(s:Frame,t:Frame,c:Command){
 if(!frame(s)||!frame(t))return false;
 const a=s.pilot,b=t.pilot,ask=a.tag===askTag,reply=a.tag===replyTag;
 const enteredEnd=t.ticks.some(k=>k.kind===2&&k.value===5),source=t.people.findIndex(p=>active(p.general));
 if(b.tag===askTag&&(!enteredEnd||(ask||reply)&&s.turn===t.turn))return false;
 if(!ask&&!reply&&enteredEnd&&owner(t,source,t.owner)&&t.prompt!==0&&basic(t.people[source]).length>0&&b.tag!==askTag)return false;
 if(a.paidEquipment){
   if(b.paidEquipment)return b.paidEquipment===a.paidEquipment&&equal(a.offerCosts,b.offerCosts);
   return outcome(s,t,a.offerCosts[0],a.paidEquipment-1);
 }
 if(!ask&&!reply)return b.tag!==replyTag&&!b.offerCosts.length&&!b.offerOutcomes.length;
 if(c.kind!==0||c.choice>a.paymentChoices.length)return false;
 if(ask){
   const id=a.paymentChoices[c.choice];
   if(id===undefined)return b.tag!==replyTag&&!b.offerCosts.length&&!b.offerOutcomes.length&&!(t.transfers[0]?.src===3+4*s.actor&&t.transfers[0]?.dst===1);
   if(!equal(t.transfers[0],move(id,3+4*s.actor,1)))return false;
   const q=ticket(s,s.actor,id),menu=gears(s.people[s.owner]);
   if(!menu.length)return outcome(s,t,q,null);
   return b.tag===replyTag&&t.actor===s.owner&&t.owner===s.owner&&t.turn===s.turn&&t.phase===5&&t.transfers.length===1&&b.offerCosts.length===1&&sameTicket(q,b.offerCosts[0])&&!b.offerOutcomes.length;
 }
 const gear=a.paymentChoices[c.choice];
 if(b.paidEquipment){
   if(gear===undefined||b.paidEquipment!==gear+1||!equal(a.offerCosts,b.offerCosts))return false;
   const paid=gearPrefix(s,s.owner,gear);
   return equal(t.transfers.slice(0,paid.length),paid);
 }
 return outcome(s,t,a.offerCosts[0],gear??null);
}
