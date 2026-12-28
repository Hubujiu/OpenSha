import {prohibits} from "../atomic/queries.ts";
import type {Frame,Command} from "../kernel.ts";
import {roster,pilotRoster} from "../generated.ts";
import {xiaHero,xiaOptions,xiaOverlap,xiaSkip} from "./h4b-xia-binding.ts";
const same=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((n,i)=>n===b[i]);
const plan=(s:Frame)=>s.pilot.tag==="xiaPlan";
const slash=(s:Frame)=>s.pilot.tag==="xiaSlash";
const recover=(s:Frame)=>s.pilot.tag==="xiaRecover";
const eligible=(s:Frame,h:number,previous=0)=>s.people.flatMap((p,i)=>i!==h&&i+1!==previous&&p.life===0&&
 !prohibits([...roster,...pilotRoster].find(q=>q.name===p.general)?.skills??[],"杀","attack",p.hand.length)?[i]:[]);
const masks=(s:Frame,h:number)=>eligible(s,h).length===0?[]:eligible(s,h).length===1?[1,2,4]:[1,2,3,4,5,6,7];
const slashes=(s:Frame,h:number)=>eligible(s,h,s.pilot.xiaPrev).flatMap(i=>[i*3,i*3+1,i*3+2]);
function valid(s:Frame,h:number){
 const x=s.pilot;
 if([x.xiaMask,x.xiaNext,x.xiaPrev,x.xiaHarm].some(n=>!Number.isSafeInteger(n)||n<0)||x.xiaPrev>s.people.length||
 x.xiaMask>7||x.xiaNext>xiaOptions(x.xiaMask).length||(!x.xiaMask&&(x.xiaNext||x.xiaPrev||x.xiaSkips.length))||
 (x.xiaHarm||x.xiaMask)&&s.owner!==h||!xiaSkip(x.xiaMask).every(i=>x.xiaSkips.includes(i)))return false;
 if(x.xiaMask&&s.phase>0&&x.xiaNext!==xiaOptions(x.xiaMask).length)return false;
 if(s.owner===h&&s.prompt===3&&x.xiaSkips.includes(3)||s.owner===h&&s.prompt===4&&x.xiaSkips.includes(4))return false;
 if(!plan(s)&&!slash(s)&&!recover(s))return !x.xiaMenus.length;
 if(h<0||s.owner!==h||s.actor!==h||s.prompt!==2||s.people[h].life!==0)return false;
 if(plan(s))return s.phase===0&&!x.xiaMask&&same(x.xiaMenus,masks(s,h))&&s.count===x.xiaMenus.length+1&&x.xiaMenus.length>0;
 if(slash(s))return s.phase===0&&x.xiaMask>0&&x.xiaNext<xiaOptions(x.xiaMask).length&&
 same(x.xiaMenus,slashes(s,h))&&s.count===x.xiaMenus.length&&same(s.followUps,x.xiaMenus.map((_,i)=>i));
 return s.phase===5&&x.xiaHarm>=s.people[h].hp&&s.count===2&&!x.xiaMenus.length;
}
export function xiaMatches(s:Frame,t:Frame,c:Command){
 const h=t.people.findIndex(p=>p.general===xiaHero.versionKey),old=s.people.findIndex(p=>p.general===xiaHero.versionKey);
 if(!valid(s,old)||!valid(t,h))return false;
 const selected=plan(s)&&c.kind===0?s.pilot.xiaMenus[c.choice]??0:0;
 const healing=recover(s)&&c.kind===0&&c.choice===0;
 for(const [i,p] of t.people.entries()){
 const flips=p.edits.filter(e=>e.kind===5),restores=p.edits.filter(e=>e.kind===6);
 if(flips.length!==Number(i===h&&xiaOverlap(selected))||restores.length!==Number(i===h&&healing)||
 [...flips,...restores].some(e=>e.value!==0))return false;
 }
 if(h<0)return !t.pilot.xiaHits.length&&!t.pilot.xiaHarm;
 const hits=t.pilot.xiaHits,indices=new Set<string>();
 for(const r of hits){
 const key=r.target+"/"+r.index,d=t.people[r.target]?.changes[r.index];
 if(indices.has(key)||r.source!==null&&(!Number.isSafeInteger(r.source)||r.source<0||r.source>=t.people.length)||
 !Number.isSafeInteger(r.turn)||r.turn<s.turn||r.turn>t.turn||!d||d.kind!==0||d.amount!==r.amount||r.amount<=0)return false;
 indices.add(key);
 }
 if(t.people.some((p,i)=>p.changes.some((d,j)=>d.kind===0&&!indices.has(i+"/"+j))))return false;
 const harm=(s.turn===t.turn?s.pilot.xiaHarm:0)+hits.filter(r=>r.turn===t.turn&&r.source===h).reduce((n,r)=>n+r.amount,0);
 if(t.pilot.xiaHarm!==(t.owner===h?harm:0))return false;
 if(healing){
 const p=s.people[h],heals=t.people[h].changes.filter(d=>d.kind===2&&d.amount===1).length;
 if(heals!==Number(p.hp<p.cap))return false;
 }
 if(plan(s)&&c.kind!==0||recover(s)&&c.kind!==0)return false;
 if(slash(s)&&(c.kind!==0||s.pilot.xiaMenus[c.choice]===undefined||!t.modes.includes(3)))return false;
 if(s.turn!==t.turn)return !selected&&!t.pilot.xiaMask;
 const mask=selected||s.pilot.xiaMask;
 if(t.pilot.xiaMask!==mask)return false;
 if(selected)return t.pilot.xiaNext===0&&t.pilot.xiaPrev===0&&slash(t);
 if(slash(s)){
 const v=s.pilot.xiaMenus[c.choice];if(c.kind!==0||v===undefined)return false;
 const target=Math.floor(v/3),n=s.pilot.xiaNext+1,option=xiaOptions(mask)[s.pilot.xiaNext];
 if(!t.modes.includes(3)||t.pilot.xiaPrev!==target+1||
 !(t.pilot.xiaNext===n||t.pilot.xiaNext===xiaOptions(mask).length&&(!eligible(t,h,target+1).length||t.people[h].life!==0))||
 option!==1&&t.prompt===5&&t.demand===1&&t.actor===target)return false;
 }else if(t.pilot.xiaPrev!==s.pilot.xiaPrev||
 !(t.pilot.xiaNext===s.pilot.xiaNext||t.pilot.xiaNext===xiaOptions(mask).length&&(!eligible(t,h,s.pilot.xiaPrev).length||t.people[h].life!==0)))return false;
 return !(plan(s)&&plan(t));
}
