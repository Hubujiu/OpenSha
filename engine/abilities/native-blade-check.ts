import type {Frame,Command} from "../kernel.ts";
import type {BladeOrigin,BladeOffer,BladeView} from "./native-blade-source.ts";
import {catalog,roster} from "../generated.ts";
export type BladeEvent={type:string;actor:number;target?:number|null;card:number;as?:string;seq:number;turn:number};
export type BladePair={stage:string;before:Frame;after:Frame;command:Command;bv:BladeView;av:BladeView;events:BladeEvent[]};
const eq=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const face=(id:number)=>catalog[id]?.[0];
function same(a:BladeOrigin,b:BladeOrigin){
 return a.source===b.source&&a.target===b.target&&a.card===b.card&&a.weapon===b.weapon&&a.turn===b.turn&&a.seq===b.seq;
}
function base(s:Frame,a:BladeOrigin){
 const p=s.people[a.source],t=s.people[a.target];
 return s.phase===3&&s.owner===a.source&&s.turn===a.turn&&a.source!==a.target&&p?.life===0&&t?.life===0&&p.equipment.includes(a.weapon)&&face(a.weapon)==="青龙偃月刀"&&face(a.card)==="杀"&&s.resolving.includes(a.card)&&a.seq>0;
}
function event(p:BladePair,kind:string,actor:number,card:number,seq:number,target?:number){
 return p.events.some(e=>e.type===kind&&e.actor===actor&&e.card===card&&e.seq===seq&&e.turn===p.before.turn&&!e.as&&(target===undefined||e.target===target));
}
function sameClock(p:BladePair){
 const s=p.before,t=p.after;return t.turn===s.turn&&t.phase===s.phase&&t.owner===s.owner&&!t.ticks.length&&t.people.every(x=>!x.changes.length);
}
function exactPay(p:BladePair,card:number,src:number,dst:number){
 const m=p.after.transfers;return eq(m,[{id:card,src,dst,bottom:false}]);
}
function menuOK(s:Frame,o:BladeOffer){
 const p=s.people[o.source],skills=roster.find(x=>x.name===p.general)?.skills??[];
 return base(s,o)&&s.prompt===2&&s.actor===o.source&&o.defense.actor===o.target&&face(o.defense.card)==="闪"&&o.defense.seq>o.seq&&
    !p.storage.length&&!skills.some(k=>["武圣","龙胆"].includes(k))&&!s.book.some(r=>r.point.startsWith("@")&&r.point!=="@drawCount"&&r.point!=="@distance")&&
    o.cards.length>0&&new Set(o.cards).size===o.cards.length&&o.cards.every(id=>id!==o.card&&face(id)==="杀"&&p.hand.includes(id))&&
    eq(o.cards,p.hand.filter(id=>catalog[id]?.[6]===1))&&s.count===o.cards.length+1&&eq(s.followUps,o.cards.map((_,i)=>i));
}
export function bladePairOK(p:BladePair):boolean {
 const {before:s,after:t,command:c,bv,av}=p;
 if(c.stamp!==s.revision||t.revision!==s.revision+1||c.actor!==s.actor)return false;
 const a=bv.evade[0],b=av.evade[0],o=bv.offer[0],n=av.offer[0];
 if(bv.evade.length>1||bv.offer.length>1||av.evade.length>1||av.offer.length>1)return false;
 if(p.stage==="direct"){
   const z=t.pilot.zhongOffer[0],w=t.pilot.zhongChecked[0],id=c.costs[0];
   return sameClock(p)&&!a&&!b&&!o&&!n&&s.prompt===3&&c.kind===2&&c.choice===0&&c.name===""&&c.costs.length===1&&c.targets.length===1&&face(id)==="杀"&&catalog[id]?.[2]===0&&s.people[c.actor].hand.includes(id)&&exactPay(p,id,3+4*c.actor,2)&&
     !!z&&!!w&&z.card===id&&z.source===c.actor&&z.token===c.stamp&&z.form==="printed"&&eq(z.targets,c.targets)&&z.sourceSeq===w.sourceSeq&&event(p,"play",z.source,id,z.sourceSeq,c.targets[0]);
 }
 if(p.stage==="evade"){
   const z=s.pilot.zhongOffer[0],j=t.pilot.zhongJournal[0];
   return sameClock(p)&&!a&&!o&&!n&&!!b&&base(t,b)&&t.prompt===5&&t.actor===b.target&&t.demand===1&&
     !!z&&!!j&&z.form==="printed"&&z.card===b.card&&z.source===b.source&&eq(z.targets,[b.target])&&z.sourceSeq===b.seq&&z.turn===b.turn&&
     c.kind===0&&c.actor===z.owner&&j.sourceSeq===z.sourceSeq&&j.target===b.target&&j.draw===1&&s.resolving.includes(b.card)&&
     t.transfers.length===1&&t.transfers[0].src===0&&t.transfers[0].dst===3+4*b.target;
 }
 if(p.stage==="menu"){
   const id=c.costs[0],moves=t.transfers;
   return sameClock(p)&&!!a&&!b&&!o&&!!n&&base(s,a)&&s.prompt===5&&s.actor===a.target&&s.demand===1&&same(a,n)&&menuOK(t,n)&&
     c.kind===6&&c.choice===0&&c.name===""&&c.actor===a.target&&c.costs.length===1&&c.targets.length===0&&face(id)==="闪"&&s.people[c.actor].hand.includes(id)&&
     n.defense.card===id&&n.defense.actor===c.actor&&event(p,"respond",c.actor,id,n.defense.seq)&&
     eq(moves,[{id,src:3+4*c.actor,dst:2,bottom:false},{id,src:2,dst:1,bottom:false}]);
 }
 if(p.stage==="launch"){
   if(!sameClock(p)||!o||a||b||n||!menuOK(s,o)||c.kind!==0||c.choice>=o.cards.length||c.actor!==o.source||c.costs.length||c.targets.length)return false;
   const id=o.cards[c.choice],z=t.pilot.zhongQueued[0],w=t.pilot.zhongChecked[0],v=t.pilot.zhongOffer[0];
   return catalog[id]?.[2]===0&&exactPay(p,id,3+4*o.source,2)&&t.resolving.includes(o.card)&&t.resolving.includes(id)&&!!z&&!!w&&!!v&&
     t.pilot.zhongQueued.length===1&&z.card===id&&z.source===o.source&&z.token===c.stamp&&z.form==="printed"&&z.face==="杀"&&z.suit===0&&eq(z.targets,[o.target])&&
     w.sourceSeq>o.defense.seq&&v.sourceSeq===w.sourceSeq&&w.eligible.includes(o.target)&&event(p,"play",o.source,id,w.sourceSeq,o.target);
 }
 if(p.stage==="nonspade"){
   if(!o||a||b||n||!menuOK(s,o)||c.kind!==0||c.choice>=o.cards.length||c.actor!==o.source||c.costs.length||c.targets.length)return false;
   const id=o.cards[c.choice],moves=t.transfers,damage=t.pilot.zhongDamage[0];
   return catalog[id]?.[2]!==0&&s.turn===t.turn&&s.owner===t.owner&&s.phase===t.phase&&!t.ticks.length&&t.prompt===3&&
     eq(moves,[{id,src:3+4*o.source,dst:2,bottom:false},{id,src:2,dst:1,bottom:false},{id:o.card,src:2,dst:1,bottom:false}])&&
     !t.resolving.includes(id)&&!t.resolving.includes(o.card)&&
     t.people.every((p,i)=>eq(p.changes,i===o.target?[{kind:0,amount:1}]:[]))&&
     t.pilot.zhongDamage.length===1&&damage?.target===o.target&&damage.amount===1&&damage.index===0&&damage.turn===s.turn&&damage.phase===3&&damage.at===0&&
     !t.pilot.zhongQueued.length&&!t.pilot.zhongOffer.length&&p.events.length===1&&p.events[0].seq>o.defense.seq&&event(p,"play",o.source,id,p.events[0].seq,o.target);
 }
 if(p.stage==="decline"){
   return sameClock(p)&&!!o&&!a&&!b&&!n&&menuOK(s,o)&&c.kind===0&&c.choice===o.cards.length&&c.actor===o.source&&!c.costs.length&&!c.targets.length&&
     exactPay(p,o.card,2,1)&&!t.resolving.includes(o.card)&&o.cards.every(id=>t.people[o.source].hand.includes(id))&&!t.pilot.zhongQueued.length&&!p.events.length;
 }
 if(p.stage==="reward"){
   const z=s.pilot.zhongOffer[0],j=t.pilot.zhongJournal[0];
   return !a&&!b&&!o&&!n&&!!z&&!!j&&c.kind===0&&c.actor===z.owner&&s.turn===t.turn&&s.phase===t.phase&&z.sourceSeq===j.sourceSeq&&z.token===j.token&&
     z.card===j.card&&j.target!==null&&j.draw===1&&t.transfers.slice(j.start,j.end).length===1&&t.transfers[j.start].src===0&&t.transfers[j.start].dst===3+4*j.target;
 }
 return false;
}
export function bladeChainOK(pairs:BladePair[]):boolean{
 const stages=pairs.map(p=>p.stage),last=stages.at(-1);
 return (last==="reward"?eq(stages,["direct","evade","menu","launch","reward"]):last==="nonspade"?eq(stages,["direct","evade","menu","nonspade"]):eq(stages,["direct","evade","menu","decline"]))&&pairs.every(bladePairOK)&&
 pairs.slice(1).every((p,i)=>eq(p.before,pairs[i].after)&&eq(p.bv,pairs[i].av));
}

function projection(s:Frame):BladeView{return {evade:s.pilot.bladeEvade,offer:s.pilot.bladeOffer};}
function trackedEvadeRequired(s:Frame,t:Frame,c:Command){
 const z=s.pilot.zhongOffer[0],j=t.pilot.zhongJournal[0];
 if(!z||!j||z.form!=="printed"||z.face!=="杀"||z.targets.length!==1||j.target!==z.targets[0]||j.draw!==1||
    c.kind!==0||c.actor!==z.owner||t.prompt!==5||t.demand!==1||t.actor!==j.target||t.turn!==z.turn||t.phase!==3||!t.resolving.includes(z.card))return false;
 return !!t.people[z.source]?.equipment.some(id=>face(id)==="青龙偃月刀");
}
function printedMenuExpected(s:Frame,t:Frame,c:Command,a:BladeOrigin){
 const source=s.people[a.source],target=t.people[a.target],skills=roster.find(x=>x.name===source?.general)?.skills??[];
 return c.kind===6&&c.choice===0&&c.actor===a.target&&c.name===""&&c.costs.length===1&&face(c.costs[0])==="闪"&&
    !!source&&!!target&&base(s,a)&&!source.storage.length&&!skills.some(k=>["武圣","龙胆"].includes(k))&&
    !s.book.some(r=>r.point.startsWith("@")&&r.point!=="@drawCount"&&r.point!=="@distance")&&
    source.hand.some(id=>face(id)==="杀")&&source.hand.filter(id=>catalog[id]?.[6]===1).every(id=>face(id)==="杀")&&
    !(target.general==="诸葛亮"&&!target.hand.length);
}
export function bladeLedger(s:Frame,t:Frame,c:Command){
 if(!s.people.some(p=>p.general==="msgs-2593-classic")&&!t.people.some(p=>p.general==="msgs-2593-classic"))
   return !s.pilot.bladeEvade.length&&!s.pilot.bladeOffer.length&&!s.pilot.bladeEvents.length&&!t.pilot.bladeEvade.length&&!t.pilot.bladeOffer.length&&!t.pilot.bladeEvents.length;
 const bv=projection(s),av=projection(t);
 if(bv.evade.length>1||bv.offer.length>1||av.evade.length>1||av.offer.length>1||bv.evade.length&&bv.offer.length||av.evade.length&&av.offer.length)return false;
 const pair=(stage:string):BladePair=>({stage,before:s,after:t,command:c,bv,av,events:t.pilot.bladeEvents});
 if(bv.offer.length){
   const o=bv.offer[0];if(c.kind!==0||c.choice>o.cards.length)return false;
   if(c.choice===o.cards.length)return bladePairOK(pair("decline"));
   return bladePairOK(pair(catalog[o.cards[c.choice]]?.[2]===0?"launch":"nonspade"));
 }
 if(av.offer.length)return bladePairOK(pair("menu"));
 if(bv.evade.length&&printedMenuExpected(s,t,c,bv.evade[0]))return false;
 if(av.evade.length||trackedEvadeRequired(s,t,c))return bladePairOK(pair("evade"));
 return true;
}
// Do not change the real Command or grant a generic player any free action.
// Only the Zuoding physical source check consumes an exact already-certified menu index.
export function bladeSourceCommand(s:Frame,c:Command):Command {
 const o=s.pilot.bladeOffer[0],id=o?.cards[c.choice];
 if(!o||id===undefined||c.kind!==0||c.actor!==o.source||!menuOK(s,o))return c;
 return {...c,kind:2,choice:0,costs:[id],targets:[o.target],name:""};
}
