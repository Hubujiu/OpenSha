import {intervened} from "../impact.ts";
import type {Frame,Command} from "../kernel.ts";
import {catalog,roster,pilotRoster} from "../generated.ts";
import {mouCao} from "./h4b-mou-cao-binding.ts";
import {hand,table,trash,deck} from "../movement.ts";
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const tag=(s:Frame,x:string)=>s.pilot.tag==="mou-"+x;
const live=(s:Frame,h:number)=>s.people.flatMap((p,i)=>i!==h&&p.life===0?[i]:[]);
const hands=(s:Frame,h:number)=>live(s,h).filter(i=>s.people[i].hand.length);
const wei=(s:Frame,h:number)=>live(s,h).filter(i=>[...roster,...pilotRoster].find(r=>r.name===s.people[i].general)?.faction==="魏");
const groups=(s:Frame,i:number)=>[0,1,2,3].filter(j=>s.people[i]?.hand.some(id=>catalog[id][2]===j));
const masks=(s:Frame,h:number)=>Array.from({length:15},(_,i)=>i+1).filter(n=>{
 const chosen=[0,1,2,3].filter(i=>n&(1<<i));
 return chosen.length===3-s.pilot.mouMarks&&chosen.every(i=>groups(s,h).includes(i));
});
const draws=(n:number)=>n===0?[0]:Array.from({length:n},(_,i)=>i+1);
function valid(s:Frame,h:number){
 const x=s.pilot;
 if(!Number.isSafeInteger(x.mouMarks)||x.mouMarks<0||x.mouMarks>2||!x.mouReady&&x.mouMarks||
    x.mouGuardRound>s.round||x.mouGuardRound<0)return false;
 if(h<0)return !x.tag.startsWith("mou-")&&!x.mouReady&&!x.mouMarks&&!x.mouGuardRound&&!x.mouTickets.length&&!x.mouCreated.length&&!x.mouConsumed.length&&!x.mouDamage.length;
 if(!s.pilot.tag.startsWith("mou-"))return !x.mouMenus.length&&!x.mouCards.length&&!x.mouTicket&&!x.mouPaid.length&&!x.mouTarget&&!x.mouHit;
 if(s.actor!==h||s.prompt!==2||s.people[h].life!==0)return false;
 if(tag(s,"init"))return s.turn===1&&s.phase===0&&!x.mouReady&&same(x.mouMenus,[0,1,2])&&s.count===3;
 if(!x.mouReady)return false;
 if(tag(s,"recover")){
   const ticket=x.mouTickets.find(t=>t.id+1===x.mouTicket);
   return !!ticket&&same(x.mouCards,ticket.cards.filter(id=>s.resolving.includes(id)))&&
     same(x.mouMenus,draws(x.mouMarks))&&s.count===x.mouMenus.length+1&&(x.mouCards.length>0||x.mouMarks>0);
 }
 if(tag(s,"reduce"))return s.count===2&&x.mouMarks>0&&!x.mouMenus.length;
 if(tag(s,"guard"))return s.people[h].role===0&&x.mouGuardRound!==s.round&&
  x.mouHit?.target===h&&x.mouHit.amount>0&&same(x.mouMenus,[...wei(s,h).map(i=>i+1),0])&&s.count===x.mouMenus.length;
 if(s.owner!==h||s.phase!==3)return false;
 if(tag(s,"qingPay"))return !!hands(s,h).length&&same(x.mouMenus,masks(s,h))&&s.count===x.mouMenus.length+1;
 if(tag(s,"qingLook"))return !!x.mouPaid.length&&same(x.mouMenus,hands(s,h))&&s.count===x.mouMenus.length;
 if(tag(s,"qingSuit"))return !!x.mouPaid.length&&hands(s,h).includes(x.mouTarget-1)&&
  same(x.mouMenus,groups(s,x.mouTarget-1))&&s.count===x.mouMenus.length;
 if(tag(s,"qingGain"))return s.count===2&&x.mouMarks<2&&!x.mouMenus.length;
 return false;
}
export function mouCaoMatches(s:Frame,t:Frame,c:Command){
 const h=t.people.findIndex(p=>p.general===mouCao.versionKey),old=s.people.findIndex(p=>p.general===mouCao.versionKey);
 if(!valid(s,old)||!valid(t,h))return false;if(h<0)return true;
 const b=s.pilot,a=t.pilot,n=b.mouMarks,choice=b.mouMenus[c.choice];
 const started=tag(s,"init"),reduced=tag(s,"reduce")&&c.choice===0,gained=tag(s,"qingGain")&&c.choice===0;
 if(s.pilot.tag.startsWith("mou-")&&c.kind!==0)return false;
 if(a.mouReady!==(b.mouReady||started)||a.mouMarks!==(started?choice:n-Number(reduced)+Number(gained)))return false;
 const guard=tag(s,"guard")&&choice!==0;
 if(a.mouGuardRound!==(guard?s.round:b.mouGuardRound))return false;
 const damage=a.mouDamage,ids=new Set<string>();
 for(const r of damage){
   const k=r.target+"/"+r.index,d=t.people[r.target]?.changes[r.index];
   if(ids.has(k)||r.source!==null&&(r.source<0||r.source>=t.people.length)||r.turn<s.turn||r.turn>t.turn||
      !d||d.kind!==0||d.amount!==r.amount||r.amount<=0)return false;
   ids.add(k);
 }
 if(t.people.some((p,i)=>p.changes.some((d,j)=>d.kind===0&&!ids.has(i+"/"+j))))return false;
 const taken=damage.filter(r=>r.target===h);
 if(a.mouCreated.length!==taken.length)return false;
 const possible=new Set([...s.resolving,...t.transfers.filter(m=>m.dst===table).map(m=>m.id)]);
 for(const r of a.mouCreated){
   if(r.id!==t.revision*1024+r.index||!taken.some(d=>d.index===r.index&&d.amount===r.amount&&d.source===r.source)||
      new Set(r.cards).size!==r.cards.length||!r.cards.every(id=>possible.has(id)))return false;
 }
 let tickets=[...b.mouTickets,...a.mouCreated];
 if(new Set(tickets.map(x=>x.id)).size!==tickets.length)return false;
 const recovered=tag(s,"recover"),accept=recovered&&choice!==undefined;
 for(const r of a.mouConsumed){
   const ticket=tickets.find(t=>t.id===r.id);if(!ticket)return false;
   if(r.reason==="accept"||r.reason==="decline"){
     if(!recovered||r.id+1!==b.mouTicket||(r.reason==="accept")!==accept)return false;
   }else if(r.reason==="dead"){if(t.people[h].life===0)return false;}
   else if(r.reason==="suppressed"){if(!b.silenced?.includes(h)&&!a.silenced?.includes(h))return false;}
   else if(r.reason==="empty"){if(n!==0||ticket.cards.some(id=>t.resolving.includes(id)))return false;}
   else return false;
   tickets=tickets.filter(t=>t.id!==r.id);
 }
 if(!same(tickets,a.mouTickets)||recovered&&!a.mouConsumed.some(r=>r.id+1===b.mouTicket))return false;
 if(accept){
   const moves=t.transfers.slice(0,b.mouCards.length);
   if(!same(moves.map(m=>m.id),b.mouCards)||moves.some(m=>m.src!==table||m.dst!==hand(h)))return false;
   if(choice>0&&t.transfers.filter(m=>m.src===deck&&m.dst===hand(h)).length!==Math.min(choice,s.draw.length+s.discard.length))return false;
 }
 if(tag(s,"qingPay")&&choice!==undefined){
   const paid=s.people[h].hand.filter(id=>choice&(1<<catalog[id][2])),moves=t.transfers.slice(0,paid.length);
   if(!same(paid,moves.map(m=>m.id))||moves.some(m=>m.src!==hand(h)||m.dst!==trash)||!tag(t,"qingLook")||!same(paid,a.mouPaid))return false;
 }else if(tag(s,"qingLook")){
   if(choice===undefined||!tag(t,"qingSuit")||a.mouTarget!==choice+1||!same(a.mouPaid,b.mouPaid)||t.transfers.length)return false;
 }else if(tag(s,"qingSuit")){
   if(choice===undefined)return false;
   const i=b.mouTarget-1,paid=s.people[i].hand.filter(id=>catalog[id][2]===choice),moves=t.transfers.slice(0,paid.length);
   if(!same(paid,moves.map(m=>m.id))||moves.some(m=>m.src!==hand(i)||m.dst!==trash)||
      (damage.some(d=>d.source===h&&d.target===i&&d.amount===1)||intervened(t,h,i,1))!==(paid.length<b.mouPaid.length))return false;
 }
 if(tag(s,"guard")){
   const i=choice===0?h:(choice??0)-1;
   if(!b.mouHit||choice===undefined)return false;
   if((damage[0]?.target!==i||damage[0].source!==b.mouHit.source)&&!intervened(t,b.mouHit.source,i,b.mouHit.amount))return false;
 }
 return true;
}
