import type {Frame,Command} from "../kernel.ts";
import type {LordMenu,LordAsk,LordView} from "./native-lord-source.ts";
import {lordDeclaredTargets} from "../intent.ts";
import {catalog,roster} from "../generated.ts";
export type LordEvent={type:string;actor:number;target:number|null;card:number;name:string;as:string;seq:number;turn:number;source:number;amount:number;nature:string};
export type LordPair={stage:string;before:Frame;after:Frame;command:Command;bv:LordView;av:LordView;events:LordEvent[]};
const eq=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const face=(id:number)=>catalog[id]?.[0];
const scope=(s:Frame,lord:number,turn:number)=>{
 const p=s.people[lord];return !!p&&p.general==="刘备"&&p.role===0&&p.life===0&&s.owner===lord&&s.phase===3&&s.turn===turn&&
   !s.book.some(r=>r.point.startsWith("@")&&r.point!=="@drawCount"&&r.point!=="@distance");
};
function allies(s:Frame,lord:number){
 return Array.from({length:s.people.length},(_,i)=>(lord+i)%s.people.length).filter(i=>i!==lord&&s.people[i].life!==2&&roster.find(h=>h.name===s.people[i].general)?.faction==="蜀");
}
function menuOK(s:Frame,m:LordMenu){
 return scope(s,m.lord,m.turn)&&s.prompt===2&&s.actor===m.lord&&m.targets.length>0&&m.allies.length>0&&
   eq(m.targets,lordDeclaredTargets(s))&&eq(m.allies,allies(s,m.lord))&&s.count===m.targets.length+1;
}
function askOK(s:Frame,a:LordAsk){
 const eligible=allies(s,a.lord),i=eligible.indexOf(a.payer);
 return scope(s,a.lord,a.turn)&&s.prompt===5&&s.demand===2&&s.slashReply===1&&s.aidedTarget===a.target&&s.actor===a.payer&&
   a.payer!==a.lord&&s.people[a.target]?.life===0&&i>=0&&eq(a.rest,eligible.slice(i+1));
}
function sameClock(p:LordPair){return p.before.turn===p.after.turn&&p.before.phase===p.after.phase&&p.before.owner===p.after.owner&&!p.after.ticks.length&&p.after.people.every(x=>!x.changes.length);}
const empty=(v:LordView)=>!v.menu.length&&!v.ask.length;
function noMoves(p:LordPair){return !p.after.transfers.length&&!p.after.pilot.zhongQueued.length;}
function publicSkill(p:LordPair,actor:number){const [e]=p.events;return p.events.length===1&&e.type==="skill"&&e.actor===actor&&e.name==="激将"&&e.turn===p.before.turn&&e.seq>0;}
export function lordPairOK(p:LordPair):boolean{
 const {before:s,after:t,command:c,bv,av}=p,m=bv.menu[0],a=bv.ask[0],n=av.menu[0],b=av.ask[0];
 if(c.stamp!==s.revision||t.revision!==s.revision+1||c.actor!==s.actor||bv.menu.length>1||bv.ask.length>1||av.menu.length>1||av.ask.length>1)return false;
 if(p.stage==="activate"){
   return sameClock(p)&&empty(bv)&&!!n&&!b&&scope(s,c.actor,n.turn)&&s.prompt===3&&s.callAllowed&&c.kind===1&&c.name==="激将"&&!c.costs.length&&!c.targets.length&&
     menuOK(t,n)&&eq(n.targets,lordDeclaredTargets(s))&&eq(n.allies,allies(s,c.actor))&&noMoves(p)&&!p.events.length;
 }
 if(p.stage==="choose"){
   return sameClock(p)&&!!m&&!a&&!n&&!!b&&menuOK(s,m)&&c.kind===0&&c.choice<m.targets.length&&!c.costs.length&&!c.targets.length&&
     b.lord===m.lord&&b.turn===m.turn&&b.target===m.targets[c.choice]&&b.payer===m.allies[0]&&eq(b.rest,m.allies.slice(1))&&askOK(t,b)&&
     noMoves(p)&&publicSkill(p,m.lord);
 }
 if(p.stage==="menu-decline"){
   return sameClock(p)&&!!m&&!a&&empty(av)&&menuOK(s,m)&&c.kind===0&&c.choice===m.targets.length&&!c.costs.length&&!c.targets.length&&noMoves(p)&&!p.events.length&&t.prompt===3&&t.actor===m.lord&&t.slashReply===0;
 }
 if(p.stage==="nonspade-immediate"){
   if(!a||m||!empty(av)||!askOK(s,a)||c.kind!==6||c.choice!==0||c.name!==""||c.costs.length!==1||c.targets.length||
      s.turn!==t.turn||s.phase!==t.phase||s.owner!==t.owner||t.ticks.length||t.prompt!==3||
      s.usage.attacks+1!==t.usage.attacks||s.usage.drank||s.usage.wine||s.usage.pending||t.usage.drank||t.usage.wine||t.usage.pending||t.actor!==a.lord||t.demand!==0||t.slashReply!==0)return false;
   const id=c.costs[0],payer=s.people[a.payer],user=s.people[a.lord],[r,e,d]=p.events;
   if(face(id)!=="杀"||catalog[id]?.[2]===0||!payer.hand.includes(id)||user.hand.includes(id)||
      !eq(t.transfers,[{id,src:3+4*a.payer,dst:2,bottom:false},{id,src:2,dst:1,bottom:false}])||
      !t.discard.includes(id)||t.resolving.includes(id)||t.people.some(x=>x.hand.includes(id))||
      p.events.length!==3||r.type!=="respond"||r.actor!==a.payer||r.card!==id||r.as!==""||
      e.type!=="play"||e.actor!==a.lord||e.card!==id||e.target!==a.target||e.as!==""||
      d.type!=="damage"||d.actor!==a.target||d.source!==a.lord||d.amount!==1||d.nature!=="normal"||
      r.seq+1!==e.seq||e.seq+1!==d.seq||p.events.some(x=>x.turn!==s.turn))return false;
   const [skill]=s.pilot.lordEvents;
   if(s.pilot.lordEvents.length!==1||skill.type!=="skill"||skill.actor!==a.lord||skill.name!=="激将"||skill.turn!==s.turn||skill.seq+1!==r.seq)return false;
   if(t.pilot.zhongQueued.length||t.pilot.zhongChecked.length||t.pilot.zhongOffer.length||t.pilot.zhongConsumed.length||
      !eq(t.pilot.zhongDamage,[{target:a.target,index:0,amount:1,turn:s.turn,phase:s.phase,at:0}]))return false;
   return s.people.length===t.people.length&&s.people.every((x,i)=>{const y=t.people[i],hit=i===a.target;
      return !!y&&x.cap===y.cap&&x.life===y.life&&x.hp===y.hp+(hit?1:0)&&eq(y.changes,hit?[{kind:0,amount:1}]:[])&&
        eq(y.hand,i===a.payer?x.hand.filter(h=>h!==id):x.hand)&&eq(x.equipment,y.equipment)&&eq(x.storage,y.storage);
   });
 }
 if(p.stage==="pass-more"||p.stage==="pass-last"){
   if(!sameClock(p)||!a||m||n||!askOK(s,a)||c.kind!==7||c.costs.length||c.targets.length||!noMoves(p)||p.events.length)return false;
   return p.stage==="pass-more"?a.rest.length>0&&!!b&&b.lord===a.lord&&b.turn===a.turn&&b.target===a.target&&b.payer===a.rest[0]&&eq(b.rest,a.rest.slice(1))&&askOK(t,b):
     a.rest.length===0&&!b&&t.prompt===3&&t.actor===a.lord&&t.slashReply===0;
 }
 if(p.stage==="spade"||p.stage==="nonspade"){
   if(!sameClock(p)||!a||m||!empty(av)||!askOK(s,a)||c.kind!==6||c.choice!==0||c.name!==""||c.costs.length!==1||c.targets.length)return false;
   const id=c.costs[0],payer=s.people[a.payer],user=s.people[a.lord],[r,e]=p.events;
   if(face(id)!=="杀"||!payer.hand.includes(id)||user.hand.includes(id)||!eq(t.transfers,[{id,src:3+4*a.payer,dst:2,bottom:false}])||
     p.events.length!==2||r.type!=="respond"||r.actor!==a.payer||r.card!==id||r.as!==""||e.type!=="play"||e.actor!==a.lord||e.card!==id||e.target!==a.target||e.as!==""||r.seq>=e.seq||r.turn!==s.turn||e.turn!==s.turn||!t.resolving.includes(id))return false;
   if(p.stage==="nonspade")return catalog[id]?.[2]!==0&&!t.pilot.zhongQueued.length&&t.prompt===5&&t.actor===a.target&&t.demand===1;
   const z=t.pilot.zhongQueued[0],w=t.pilot.zhongChecked[0],o=t.pilot.zhongOffer[0];
   return catalog[id]?.[2]===0&&t.pilot.zhongQueued.length===1&&!!z&&!!w&&!!o&&z.source===a.lord&&z.payer===a.payer&&z.form==="lord"&&z.card===id&&z.token===c.stamp&&z.turn===s.turn&&
     eq(z.targets,[a.target])&&s.people[z.owner]?.general==="msgs-2593-classic"&&z.owner!==a.lord&&w.sourceSeq===e.seq&&o.sourceSeq===e.seq&&w.eligible.includes(a.target);
 }
 if(p.stage==="reward"){
   const z=s.pilot.zhongOffer[0],j=t.pilot.zhongJournal[0];
   return empty(bv)&&empty(av)&&!!z&&!!j&&c.kind===0&&c.actor===z.owner&&s.turn===t.turn&&s.phase===t.phase&&z.sourceSeq===j.sourceSeq&&z.token===j.token&&z.card===j.card&&j.target!==null&&j.draw===1&&
      t.transfers.slice(j.start,j.end).length===1&&t.transfers[j.start].src===0&&t.transfers[j.start].dst===3+4*j.target;
 }
 return false;
}
export function lordChainOK(ps:LordPair[]){
 const stages=ps.map(p=>p.stage),allowed=[["activate","menu-decline"],["activate","choose","nonspade-immediate"],["activate","choose","nonspade"],["activate","choose","spade","reward"],["activate","choose","pass-more","pass-last"],["activate","choose","pass-more","spade","reward"]];
 return allowed.some(x=>eq(x,stages))&&ps.every(p=>lordPairOK(p)&&eq(p.events,p.after.pilot.lordEvents))&&ps.slice(1).every((p,i)=>eq(p.before,ps[i].after)&&eq(p.bv,ps[i].av));
}

function projected(s:Frame):LordView{return {menu:s.pilot.lordMenu,ask:s.pilot.lordAsk};}
const present=(s:Frame)=>s.people.some(p=>p.general==="msgs-2593-classic");
export function lordLedger(s:Frame,t:Frame,c:Command){
 if(!present(s)&&!present(t))return !s.pilot.lordMenu.length&&!s.pilot.lordAsk.length&&!s.pilot.lordEvents.length&&!t.pilot.lordMenu.length&&!t.pilot.lordAsk.length&&!t.pilot.lordEvents.length;
 const bv=projected(s),av=projected(t);
 if(bv.menu.length>1||bv.ask.length>1||av.menu.length>1||av.ask.length>1||bv.menu.length&&bv.ask.length||av.menu.length&&av.ask.length)return false;
 const pair=(stage:string):LordPair=>({stage,before:s,after:t,command:c,bv,av,events:t.pilot.lordEvents});
 if(bv.menu.length)return lordPairOK(pair(c.choice===bv.menu[0].targets.length?"menu-decline":"choose"));
 if(bv.ask.length){
   if(c.kind===7)return lordPairOK(pair(bv.ask[0].rest.length?"pass-more":"pass-last"));
   if(c.kind===6)return lordPairOK(pair(catalog[c.costs[0]]?.[2]===0?"spade":t.prompt===3?"nonspade-immediate":"nonspade"));
   return false;
 }
 if(av.menu.length||c.kind===1&&c.name==="激将"&&s.phase===3&&s.owner===s.actor&&s.prompt===3)return lordPairOK(pair("activate"));
 if(av.ask.length)return false;
 return true;
}
export function lordSourceRequired(s:Frame,c:Command){
 const a=s.pilot.lordAsk[0],id=c.costs[0];
 return !!a&&askOK(s,a)&&c.kind===6&&c.choice===0&&c.actor===a.payer&&c.name===""&&c.costs.length===1&&face(id)==="杀"&&catalog[id]?.[2]===0&&s.people[a.payer].hand.includes(id);
}
