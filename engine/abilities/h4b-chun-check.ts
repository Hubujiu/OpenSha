import {prohibits} from "../atomic/queries.ts";
import type {Command,Frame} from "../kernel.ts";
import {catalog,roster,pilotRoster} from "../generated.ts";
import {chunHero,chunSkill,chunRange} from "./h4b-chun-binding.ts";
import {deck,gear,hand,trash} from "../movement.ts";
import {rule} from "../vm.ts";
const same=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((id,i)=>id===b[i]);
const active=(f:Frame)=>f.people[f.owner]?.general===chunHero.versionKey&&f.phase===3;
const pool=(f:Frame)=>[...f.people[f.owner].hand,...f.people[f.owner].equipment];
const payTag=(f:Frame)=>f.pilot.tag==="chunPay";
const slashTag=(f:Frame)=>f.pilot.tag==="chunSlash";
function possibleTargets(f:Frame){
  if(!active(f))return [];
  const p=f.people[f.owner],living=f.people.map((_,i)=>i).filter(i=>f.people[i].life!==2);
  const reach=catalog[p.equipment.find(id=>catalog[id][4]==="weapon")??-1]?.[5]??1;
  return living.filter(i=>{
    const q=f.people[i],gap=Math.abs(living.indexOf(i)-living.indexOf(f.owner));
    const d=rule("distance",gap,living.length-gap,+q.slots.includes("defensive"),+p.slots.includes("offensive"));
    const empty=prohibits([...roster,...pilotRoster].find(r=>r.name===q.general)?.skills??[],"杀","attack",q.hand.length);
    return i!==f.owner&&q.life===0&&!empty&&d<=reach;
  });
}
function validWindow(f:Frame){
  if(!payTag(f)&&!slashTag(f))return f.pilot.chunCost===0&&f.pilot.chunPicked.length===0&&f.pilot.chunTargets.length===0;
  if(!active(f)||f.owner!==f.actor||f.prompt!==2||!f.flags.includes(chunSkill.key))return false;
  if(slashTag(f))return f.count>=2&&same(f.followUps,Array.from({length:f.count-1},(_,i)=>i))&&
    f.pilot.chunCost===0&&f.pilot.chunPicked.length===0&&same(f.pilot.chunTargets,possibleTargets(f))&&
    f.count===f.pilot.chunTargets.length+1;
  const picked=f.pilot.chunPicked;
  return f.pilot.chunCost>picked.length&&f.pilot.chunCost<=3&&
    new Set(picked).size===picked.length&&picked.every(id=>pool(f).includes(id))&&
    f.count===pool(f).length-picked.length&&f.pilot.chunTargets.length===0;
}
export function chunMatches(s:Frame,t:Frame,c:Command){
  const i=t.people.findIndex(p=>p.general===chunHero.versionKey);
  const losses=i<0?0:t.transfers.filter(m=>m.src===gear(i)&&m.dst!==m.src).length;
  if(t.pilot.chunLost!==(i<0?0:Math.min(3,s.pilot.chunLost+losses))||
    !validWindow(s)||!validWindow(t))return false;
  const activation=c.kind===1&&c.name===chunSkill.key;
  const used=s.turn===t.turn&&(s.flags.includes(chunSkill.key)||activation);
  if(t.flags.includes(chunSkill.key)!==used)return false;
  const priorRange=s.turn===t.turn&&s.flags.includes(chunRange);
  const chosen=payTag(s)&&c.kind===0?pool(s).filter(id=>!s.pilot.chunPicked.includes(id))[c.choice]:undefined;
  const ids=chosen===undefined?[]:[...s.pilot.chunPicked,chosen];
  const final=payTag(s)&&ids.length===s.pilot.chunCost;
  const count=activation?Math.min(3-s.pilot.chunLost,pool(s).length+Math.min(3,s.draw.length+s.discard.length)):0;
  const empty=activation&&count===0;
  const range=empty||final&&ids.every(id=>catalog[id][1]!==1&&catalog[id][1]!==2);
  const slash=empty||final&&ids.every(id=>catalog[id][1]!==0);
  if(t.flags.includes(chunRange)!==(priorRange||range)&&t.turn===s.turn)return false;
  if(t.turn!==s.turn&&t.flags.includes(chunRange))return false;
  if(activation){
    if(!active(s)||s.actor!==s.owner||s.flags.includes(chunSkill.key))return false;
    const draws=t.transfers.filter(m=>m.src===deck&&m.dst===hand(s.owner)).length;
    if(draws!==Math.min(3,s.draw.length+s.discard.length)&&t.result===0)return false;
    if(count>0&&(!payTag(t)||t.pilot.chunCost!==count||t.pilot.chunPicked.length!==0))return false;
  }else if(payTag(s)){
    if(chosen===undefined)return false;
    if(!final)return payTag(t)&&t.turn===s.turn&&!t.transfers.length&&
      t.pilot.chunCost===s.pilot.chunCost&&same(t.pilot.chunPicked,ids);
    const paid=t.transfers.filter(m=>m.dst===trash&&(m.src===hand(s.owner)||m.src===gear(s.owner))).map(m=>m.id);
    if(!same(paid,ids)||payTag(t))return false;
  }else if(payTag(t))return false;
  if(slashTag(t)!==(slash&&t.turn===s.turn&&t.result===0&&possibleTargets(t).length>0))return false;
  if(slashTag(s)){
    if(c.kind!==0||slashTag(t))return false;
    if(c.choice<s.count-1?!t.modes.includes(3):t.modes.includes(3))return false;
  }
  return true;
}
