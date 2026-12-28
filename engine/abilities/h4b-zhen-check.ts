import type {Frame,Command} from "../kernel.ts";
import {zhenHero} from "./h4b-zhen-binding.ts";
import {catalog} from "../generated.ts";
import {hand,trash} from "../movement.ts";
const same=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((n,i)=>n===b[i]);
const choose=(s:Frame)=>s.pilot.tag==="zhenChoose";
const show=(s:Frame)=>s.pilot.tag==="zhenShow";
const alive=(s:Frame)=>s.people.flatMap((p,i)=>p.life===0?[i]:[]);
const black=(id:number)=>catalog[id]?.[2]===0||catalog[id]?.[2]===2;
const start=(s:Frame,h:number,i:number)=>{
 const live=alive(s),p=live.indexOf(i);
 return p<0?[]:[...live.slice(p),...live.slice(0,p)].filter(x=>x!==h).slice(0,Math.ceil(live.length/2));
};
function valid(s:Frame,h:number){
 const list=s.pilot.zhenExempt;
 if(new Set(list).size!==list.length||list.some(id=>!black(id)||!s.people[h]?.hand.includes(id))||
   list.length>0&&(h!==s.owner||h<0))return false;
 const pending=s.pilot.zhenQueue??[];
 if(pending.length && (choose(s)||show(s)||s.phase!==0||s.owner!==h||s.prompt!==2||
    new Set(pending).size!==pending.length||pending.some(i=>i===h||!s.people[i])))return false;
 if(!choose(s)&&!show(s))return s.pilot.zhenRemaining.length===0;
 if(h<0||s.owner!==h||s.phase!==0||s.prompt!==2||s.people[h].life!==0)return false;
 if(choose(s))return s.actor===h&&s.count===alive(s).length+1&&s.pilot.zhenRemaining.length===0;
 const rest=s.pilot.zhenRemaining;
 return rest.length>0&&rest[0]===s.actor&&s.actor!==h&&s.people[s.actor].life===0&&
   s.count===s.people[s.actor].hand.length&&s.count>0&&new Set(rest).size===rest.length&&rest.every(i=>i!==h&&i>=0&&i<s.people.length);
}
export function zhenMatches(s:Frame,t:Frame,c:Command){
 const h=t.people.findIndex(p=>p.general===zhenHero.versionKey),old=s.people.findIndex(p=>p.general===zhenHero.versionKey);
 if(!valid(s,old)||!valid(t,h))return false;
 if(h<0)return t.pilot.zhenExempt.length===0;
 let rest:readonly number[]=s.pilot.zhenQueue??[];let gain:number|undefined;
 if(choose(s)){
   if(c.kind!==0)return false;
   const i=alive(s)[c.choice];
   if(i!==undefined)rest=start(s,h,i);
 }else if(show(s)){
   if(c.kind!==0)return false;
   const id=s.people[s.actor].hand[c.choice];
   if(id===undefined)return false;
   const src=hand(s.actor),dst=black(id)?hand(h):trash;
   // The chosen hand card must move by the intended first transfer.
   const m=t.transfers[0];
   if(!m||m.id!==id||m.src!==src||m.dst!==dst)return false;
   if(black(id))gain=id;
   rest=s.pilot.zhenRemaining.slice(1);
 }
 const expected=rest.slice(rest.findIndex(i=>s.people[i].life===0&&s.people[i].hand.length));
 const remaining=rest.some(i=>s.people[i].life===0&&s.people[i].hand.length)?expected:[];
 if(t.pilot.zhenQueue?.length){
   if(t.turn!==s.turn || !same(rest,t.pilot.zhenQueue))return false;
 }else if(t.turn===s.turn&&t.phase===0){
   if(show(t)!==(remaining.length>0)||show(t)&&!same(remaining,t.pilot.zhenRemaining))return false;
 }else if(t.result===0&&remaining.length>0||show(t)&&t.turn===s.turn)return false;
 if(choose(s)&&choose(t)&&s.turn===t.turn)return false;
 let exempt=s.pilot.zhenExempt.slice();
 for(const [i,m] of t.transfers.entries()){
   if(m.src===hand(h)&&m.dst!==m.src)exempt=exempt.filter(id=>id!==m.id);
   if(i===0&&gain!==undefined)exempt.push(gain);
 }
 if(t.turn!==s.turn)exempt=[];
 return same(exempt,t.pilot.zhenExempt);
}
