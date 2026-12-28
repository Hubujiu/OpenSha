import type {Frame,Command} from "../kernel.ts";
import {catalog,basePack,roster} from "../generated.ts";
import {rule} from "../vm.ts";
import {rulesView} from "../intent.ts";
import {distanceQuery,statQuery} from "../ruleset/core.ts";
import {decide} from "../ruleset/permissions.ts";
import {hand,gear,trash} from "../movement.ts";
const version="msgs-1190-classic",same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const integer=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const card=(n:number)=>integer(n)&&n<catalog.length;
const id=(s:Frame,n:number)=>integer(n)&&n<s.people.length;
const black=(s:Frame,a:number)=>s.people[a]?.hand.filter(i=>catalog[i][2]%2===0)??[];
function reaches(s:Frame,a:number,b:number){
 if(a===b||s.people[a]?.life!==0||s.people[b]?.life!==0)return false;
 const p=s.people[a],q=s.people[b],live=s.people.flatMap((t,i)=>t.life!==2?[i]:[]),gap=Math.abs(live.indexOf(a)-live.indexOf(b));
 const base=rule("distance",gap,live.length-gap,+q.slots.includes("defensive"),+p.slots.includes("offensive"));
 const view=rulesView(s),range=statQuery(s.book,view,"@reach",a,catalog[p.equipment.find(i=>catalog[i][4]==="weapon")??-1]?.[5]??1);
 return !!decide(s.book,view,"@inRange",a,b,{name:""},Number(distanceQuery(s.book,view,a,b,base)<=range),0,1);
}
const right=(s:Frame,a:number,l:number)=>s.people.flatMap((p,i)=>i!==a&&i!==l&&p.life===0&&p.hand.length&&reaches(s,i,l)?[i]:[]);
const left=(s:Frame,a:number)=>s.people.flatMap((p,i)=>i!==a&&p.life===0&&right(s,a,i).length?[i]:[]);
export function jianshuFrameAvailable(s:Frame){
 const j=s.pilot.jianshu,p=s.people[s.actor];
 return !!j&&!j.receipt&&!j.stage&&p?.general===version&&p.life===0&&s.actor===s.owner&&s.phase===3&&black(s,s.actor).length>0&&left(s,s.actor).length>0;
}
export function jianshuOpening(s:Frame){
 const j=s.pilot.jianshu;
 return !j||!j.receipt&&!j.stage&&s.people.length===5&&!s.seatRing&&(!s.pilot.yongdi||s.pilot.spCombined===true)&&!s.pilot.jinglue&&
  same(s.book,basePack.rules)&&s.pool.flat().every(n=>n===version||roster.some(h=>h.name===n));
}
export function jianshuFields(s:Frame){
 const j=s.pilot.jianshu;
 if(!j)return true;
 if(s.people.length!==5||s.seatRing||s.pilot.yongdi&&s.pilot.spCombined!==true||s.pilot.jinglue||!Array.isArray(j.menu)||!integer(j.card)||!integer(j.left))return false;
 const r=j.receipt;
 if(!r){
  if(!j.stage)return !j.menu.length&&!j.card&&!j.left;
  if(s.prompt!==2||s.actor!==s.owner||s.phase!==3||s.people[s.actor]?.general!==version||s.people[s.actor].life!==0||s.count!==j.menu.length+1)return false;
  if(j.stage==="card")return !j.card&&!j.left&&same(j.menu,black(s,s.actor));
  if(j.stage==="left")return j.card>0&&!j.left&&black(s,s.actor).includes(j.card-1)&&same(j.menu,left(s,s.actor));
  return j.stage==="right"&&j.card>0&&j.left>0&&black(s,s.actor).includes(j.card-1)&&left(s,s.actor).includes(j.left-1)&&same(j.menu,right(s,s.actor,j.left-1));
 }
 if(!["picking","settling","done"].includes(r.phase)||j.card||j.left||![r.actor,r.left,r.right].every(i=>id(s,i))||new Set([r.actor,r.left,r.right]).size!==3||s.people[r.actor].general!==version||
   !card(r.gift)||catalog[r.gift][2]%2!==0||!integer(r.at)||!r.at||r.at>s.revision||!integer(r.first)||!integer(r.second)||
   r.first>catalog.length||r.second>catalog.length||!Array.isArray(r.discarded)||!Array.isArray(r.losses)||!r.discarded.every(card)||
   new Set(r.discarded).size!==r.discarded.length||r.discarded.length>2||new Set(r.losses).size!==r.losses.length)return false;
 if(r.second){
  if(!r.first||r.first===r.second||r.phase==="picking")return false;
  const a=catalog[r.first-1][3],b=catalog[r.second-1][3],winner=a===b?0:(rule("rankWin",a,b)?r.left:r.right)+1;
  const losers=winner?[winner===r.left+1?r.right:r.left]:[r.left,r.right];
  if(r.winner!==winner||!r.losses.every(i=>losers.includes(i))||!winner&&r.discarded.length)return false;
 }else if(r.winner||r.discarded.length||r.losses.length||r.phase!=="picking")return false;
 if(!j.stage)return !j.menu.length;
 if(s.prompt!==2||s.count!==j.menu.length)return false;
 if(j.stage==="first")return r.phase==="picking"&&!r.first&&s.actor===r.left&&same(j.menu,s.people[r.left].hand);
 if(j.stage==="second")return r.phase==="picking"&&r.first>0&&!r.second&&s.people[r.left].hand.includes(r.first-1)&&s.actor===r.right&&same(j.menu,s.people[r.right].hand);
 return j.stage==="penalty"&&r.phase==="settling"&&r.winner>0&&r.discarded.length<2&&s.actor===r.winner-1&&same(j.menu,[...s.people[s.actor].hand,...s.people[s.actor].equipment]);
}
export function jianshuMatches(s:Frame,t:Frame,c:Command){
 const a=s.pilot.jianshu,b=t.pilot.jianshu;
 if(!a&&!b)return true;
 if(!a||!b||!jianshuFields(s)||!jianshuFields(t))return false;
 const r=a.receipt,n=b.receipt;
 if(!r){
  if(c.kind===1&&c.name==="间书")return !n&&b.stage==="card";
  if(a.stage&&c.kind===0){
   if(c.choice===a.menu.length)return !n&&!b.stage;
   if(a.stage==="card")return !n&&b.stage==="left"&&b.card===a.menu[c.choice]+1;
   if(a.stage==="left")return !n&&b.stage==="right"&&b.card===a.card&&b.left===a.menu[c.choice]+1;
   return a.stage==="right"&&!!n&&n.actor===s.actor&&n.left===a.left-1&&n.right===a.menu[c.choice]&&n.gift===a.card-1&&n.at===t.revision&&
     !n.first&&!n.second&&n.phase==="picking"&&t.transfers.some(m=>m.id===n.gift&&m.src===hand(n.actor)&&m.dst===hand(n.left));
  }
  return !n&&!b.stage;
 }
 if(!n||r.actor!==n.actor||r.left!==n.left||r.right!==n.right||r.gift!==n.gift||r.at!==n.at||r.first&&r.first!==n.first||r.second&&r.second!==n.second||
  r.second&&r.winner!==n.winner||r.phase==="done"&&n.phase!=="done"||r.phase==="settling"&&n.phase==="picking")return false;
 if(!r.first&&n.first){
  if(a.stage!=="first"||c.kind!==0||n.first!==a.menu[c.choice]+1||b.stage!=="second"||t.transfers.length||!same(t.people,s.people.map(p=>({...p,changes:[],edits:[]}))))return false;
 }else if(a.stage==="first"&&c.kind===0&&!n.first)return false;
 if(!r.second&&n.second){
  if(a.stage!=="second"||c.kind!==0||n.second!==a.menu[c.choice]+1||
    !t.transfers.some(m=>m.id===n.first-1&&m.src===hand(r.left)&&m.dst===trash)||
    !t.transfers.some(m=>m.id===n.second-1&&m.src===hand(r.right)&&m.dst===trash))return false;
 }else if(a.stage==="second"&&c.kind===0&&!n.second)return false;
 const added=n.discarded.slice(r.discarded.length);
 if(!same(n.discarded.slice(0,r.discarded.length),r.discarded)||added.length>1)return false;
 if(added.length){
  if(a.stage!=="penalty"||c.kind!==0||added[0]!==a.menu[c.choice]||!t.transfers.some(m=>m.id===added[0]&&m.dst===trash&&(m.src===hand(s.actor)||m.src===gear(s.actor))))return false;
 }else if(a.stage==="penalty"&&c.kind===0)return false;
 if(!same(n.losses.slice(0,r.losses.length),r.losses)||!n.losses.slice(r.losses.length).every(i=>t.people[i].changes.some(d=>d.kind===1&&d.amount===1)))return false;
 if(r.phase!=="done"&&n.phase==="done"){
  if(!n.second)return false;
  const loss=n.winner?[n.winner===n.left+1?n.right:n.left]:[n.left,n.right];
  if(loss.some(i=>!n.losses.includes(i)&&t.people[i].life!==2))return false;
  const winner=t.people[n.winner-1];
  if(n.winner&&n.discarded.length<2&&winner.life===0&&s.turn===t.turn&&winner.hand.length+winner.equipment.length)return false;
 }
 return true;
}
