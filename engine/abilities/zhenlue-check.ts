import type {Frame,Command} from "../kernel.ts";
import {catalog,roster,basePack} from "../generated.ts";
import type {ZhenOrigin} from "./zhenlue-native.ts";
import {hand,gear,stored,table} from "../movement.ts";
const version="msgs-1190-classic",same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const integer=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const validActor=(s:Frame,n:number)=>integer(n)&&n<s.people.length;
const family=(name:string)=>catalog.find(c=>c[0]===name)?.[1];
function live(s:Frame,id:number){return s.resolving.includes(id)||s.people.some(p=>p.delays.includes(id));}
function shape(s:Frame,o:ZhenOrigin){
 return integer(o.card)&&o.card<catalog.length&&validActor(s,o.actor)&&integer(o.stamp)&&o.stamp>0&&o.stamp<=s.revision&&
   (o.family===1||o.family===2)&&family(o.name)===o.family&&typeof o.locked==="boolean"&&
   o.locked===(o.family===1&&s.people[o.actor].general===version);
}
function combinedFields(s:Frame){
 const p=s.pilot;
 if(p.spCombined!==undefined&&typeof p.spCombined!=="boolean")return false;
 if(p.spCombined!==true)return true;
 return !!p.yongdi&&!!p.jianshu&&!!p.zhenlue&&s.people.length===5&&!s.seatRing&&!p.baiyi&&!p.jinglue;
}
export function zhenOpening(s:Frame){
 if(!combinedFields(s))return false;
 const z=s.pilot.zhenlue;
 return !z||s.people.length===5&&!s.seatRing&&(s.pilot.spCombined===true||!s.pilot.yongdi&&!s.pilot.jianshu)&&!s.pilot.jinglue&&same(s.book,basePack.rules)&&
   s.pool.flat().every(n=>n===version||roster.some(h=>h.name===n))&&[z.active,z.created,z.vetoes,z.windows].every(x=>Array.isArray(x)&&!x.length);
}
export function zhenFields(s:Frame){
 if(!combinedFields(s))return false;
 const z=s.pilot.zhenlue;if(!z)return true;
 if(s.people.length!==5||s.seatRing||s.pilot.spCombined!==true&&(s.pilot.yongdi||s.pilot.jianshu)||s.pilot.jinglue||
    ![z.active,z.created,z.vetoes,z.windows].every(Array.isArray))return false;
 if(!z.active.every(o=>shape(s,o)&&live(s,o.card))||new Set(z.active.map(o=>o.card)).size!==z.active.length||
   !z.created.every(o=>shape(s,o)&&o.stamp===s.revision)||z.created.length>1)return false;
 if(!z.vetoes.every(v=>integer(v.card)&&v.card<catalog.length&&validActor(s,v.actor)&&validActor(s,v.subject)&&v.stamp===s.revision&&
    (v.kind==="trick"||v.kind==="counter")))return false;
 const all=s.windows.filter(w=>w.kind===0),bases=z.active.filter(o=>o.name!=="无懈可击"&&s.resolving.includes(o.card));
 if(z.windows.length!==all.length)return false;
 return z.windows.every((w,i)=>{
  const origin=z.active.find(o=>o.card===w.base),last=z.active.find(o=>o.card===w.latest),x=all[i];
  return bases.length===1&&bases[0].card===w.base&&!!origin&&!!last&&s.resolving.includes(w.latest)&&x.chain.every(id=>z.active.some(o=>o.card===id&&o.name==="无懈可击"))&&origin.actor===w.actor&&last.actor===w.latestActor&&w.subject===x.subject&&typeof w.judging==="boolean"&&
   (!w.judging||origin.family===2)&&w.latest===(x.chain.at(-1)??w.base)&&(!x.chain.length||last.name==="无懈可击")&&
   (!origin.locked||!x.chain.length)&&(!last.locked||!x.seats.length);
 });
}
export function zhenlueMatches(s:Frame,t:Frame,c:Command){
 if(!combinedFields(s)||!combinedFields(t)||(s.pilot.spCombined??false)!==(t.pilot.spCombined??false))return false;
 const a=s.pilot.zhenlue,b=t.pilot.zhenlue;
 if(!a&&!b)return true;
 if(!a||!b||!zhenFields(s)||!zhenFields(t))return false;
 let expected:ZhenOrigin[]=[];
 if((c.kind===2||c.kind===6&&s.demand===3)&&c.costs.length){
  const id=c.costs[0],name=c.name||catalog[id]?.[0],f=family(name);
  if(f===1||f===2){
   if(c.costs.length!==1||!t.transfers.some(m=>m.id===id&&m.dst===table&&(m.src===hand(c.actor)||m.src===gear(c.actor)||m.src===stored(c.actor)&&s.people[c.actor].storage.includes(id))))return false;
   expected=[{card:id,actor:c.actor,name,family:f,stamp:t.revision,locked:f===1&&s.people[c.actor].general===version}];
  }
 }
 if(!same(expected,b.created))return false;
 const active=[...a.active.filter(o=>!expected.some(x=>x.card===o.card)),...expected].filter(o=>live(t,o.card));
 if(!same(active,b.active))return false;
 return b.vetoes.every(v=>[...a.active,...expected].some(o=>o.card===v.card&&o.actor===v.actor&&o.locked&&o.family===1&&
   (v.kind==="counter"?o.name==="无懈可击":o.name!=="无懈可击")));
}
