import {catalog} from "../generated.ts";
import {hand,gear,table,trash} from "../movement.ts";
import type {Frame,Command} from "../kernel.ts";
const hero="msgs-14393-classic",sand=hero+"/sk-14394",jiyu=hero+"/sk-14395",second=jiyu+"/second",bonus="guansha/14393";
const same=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((x,i)=>x===b[i]);
const valid=(a:readonly number[])=>a.every(x=>Number.isSafeInteger(x)&&x>=0&&x<catalog.length)&&new Set(a).size===a.length;
const group=(id:number)=>catalog[id][1]===2?1:catalog[id][1];
const owner=(s:Frame)=>s.people.findIndex(p=>p.general===hero);
const pending=(s:Frame)=>s.pilot.louPending??[];
const menu=(s:Frame)=>s.pilot.louMenu??[];
const spent=(s:Frame)=>s.pilot.louSpent??false;
const active=(s:Frame,h:number)=>h>=0&&s.owner===h&&s.actor===h&&s.phase===3&&s.people[h].life===0;
const count=(s:Frame)=>s.flags.filter(f=>f===bonus).length;
function frame(s:Frame){
 const h=owner(s),ids=pending(s),m=menu(s);
 return valid(ids)&&valid(m)&&(!s.pilot.louResponse||s.prompt===5&&([1,3,4].includes(s.demand)||s.borrowUse))&&
   (h<0?!spent(s)&&!ids.length&&!m.length&&!count(s)&&!s.pilot.louResponse:
    (!ids.length||s.owner===h&&s.flags.includes(jiyu))&&
    (!m.length||active(s,h)&&s.prompt===2&&s.count===m.length+1&&same(m,s.people[h].hand))&&
    (!count(s)||s.owner===h&&spent(s)));
}
export function louMatches(s:Frame,t:Frame,c:Command){
 if(!frame(s)||!frame(t))return false;
 const h=owner(s),stay=s.turn===t.turn,old=pending(s),now=pending(t),opts=menu(s),next=menu(t);
 const replace=c.kind===1&&c.name===sand,invoke=c.kind===1&&c.name===jiyu;
 if(spent(t)!==(spent(s)||replace))return false;
 if(!stay&&now.length)return false;
 if(stay&&!replace&&count(t)!==count(s))return false;
 if(h<0)return !replace&&!invoke&&!opts.length&&!next.length&&!now.length;
 const p=s.people[h],own=hand(h);
 const gifts=t.transfers.filter(m=>m.src===table&&m.dst===own).map(m=>m.id);
 const hit=(id:number,src:number)=>t.transfers.some(m=>m.id===id&&m.src===src&&m.dst===trash);
 const fromDeck=(ids:readonly number[])=>valid(ids)&&ids.every(id=>s.draw.includes(id));
 if(replace){
   return active(s,h)&&s.prompt===3&&!spent(s)&&!opts.length&&!next.length&&p.hand.length+p.equipment.length>0&&
     p.hand.every(id=>hit(id,own))&&p.equipment.every(id=>hit(id,gear(h)))&&
     gifts.length===p.hand.length+p.equipment.length&&fromDeck(gifts)&&gifts.every(id=>group(id)===0)&&
     (!stay||count(t)===new Set(gifts.map(id=>catalog[id][0])).size)&&(!stay||same(now,old));
 }
 if(invoke){
   return active(s,h)&&s.prompt===3&&stay&&!s.flags.includes(jiyu)&&!opts.length&&p.hand.length>0&&
     same(next,p.hand)&&t.prompt===2&&!t.transfers.length&&same(now,old);
 }
 if(opts.length){
   if(!active(s,h)||c.kind!==0||!stay||next.length)return false;
   if(c.choice===opts.length)return !t.transfers.length&&same(now,old)&&!t.flags.includes(jiyu);
   const id=opts[c.choice];
   if(id===undefined||!hit(id,own)||!fromDeck(gifts)||!t.flags.includes(jiyu))return false;
   const expected=[0,1,3].filter(f=>f!==group(id)&&s.draw.some(i=>group(i)===f));
   const repeat=s.flags.includes(second);
   return same(gifts.map(group),expected)&&t.flags.includes(second)===repeat&&same(now,repeat?[]:gifts);
 }
 if(next.length)return false;
 if(!stay)return !now.length;
 const use=active(s,h)&&s.flags.includes(jiyu)&&old.length>0&&
   (c.kind===2||c.kind===6&&s.pilot.louResponse===true);
 const left=use?old.filter(id=>!c.costs.includes(id)):old;
 const unlocked=use&&!left.length;
 return same(now,left)&&(!unlocked||!t.flags.includes(jiyu)&&t.flags.includes(second))&&
   t.flags.includes(second)===(s.flags.includes(second)||unlocked)&&
   (unlocked||t.flags.includes(jiyu)===s.flags.includes(jiyu));
}
