import {retrial} from "../atomic/queries.ts";
import type {Frame,Command} from "../kernel.ts";
import {catalog,roster,pilotRoster} from "../generated.ts";
import {hand,gear,delay,stored,deck,table,trash} from "../movement.ts";
import type {ChenDingState,ChenReward} from "./chen-judge-ledger.ts";
const v="msgs-3338-classic",key=v+"/sk-3339";
const families=["基本","锦囊","锦囊","装备"];
const names=["基本","锦囊","装备"];
const same=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((x,i)=>x===b[i]);
const equals=(a:ChenDingState,b:ChenDingState)=>a.owner===b.owner&&a.target===b.target&&a.paid===b.paid&&a.card===b.card;
const owner=(s:Frame)=>s.people[s.owner]?.general===v&&s.people[s.owner].life===0;
const pay=(s:Frame)=>s.people[s.owner].hand.filter(i=>!s.flags.includes(key+"/"+families[catalog[i][1]]));
const targets=(s:Frame)=>s.people.flatMap((p,i)=>p.life===0&&p.hp<p.cap&&!s.flags.includes(key+"/done/"+i)?[i]:[]);
const ghost=(s:Frame):readonly string[]=>[...roster,...pilotRoster].find(h=>h.name===s.people[s.actor]?.general)?.skills??[];
function retrials(s:Frame){
  const p=s.people[s.actor],skills=ghost(s);
  if(!p||p.life!==0)return [];
  const pool=[...p.hand,...p.equipment],eligible=pool.filter(id=>
    retrial(skills,p.hand.includes(id)?"hand":"equipment",catalog[id][2]%2===0));
  return (eligible.length?eligible:skills.includes("鬼道")?pool.filter(i=>catalog[i][2]%2===0):[]).map(x=>x+1);
}
function familyMarks(s:Frame){
  return names.filter(f=>s.flags.includes(key+"/"+f));
}
function categoryMatches(s:Frame,t:Frame,c:Command){
  if(t.turn!==s.turn||t.people[t.owner]?.general!==v)return familyMarks(t).length===0;
  if(s.people[s.owner]?.general!==v)return familyMarks(t).length===0;
  const used=new Set(familyMarks(s));
  if(c.kind===2&&c.actor===s.owner){
    const face=c.name?catalog.find(x=>x[0]===c.name):catalog[c.costs[0]];
    if(face)used.add(families[face[1]]);
  }
  const recast=c.kind===3&&c.actor===s.owner&&c.costs.length===1?c.costs[0]:undefined;
  // Estate cleanup and the lord's penalty are inventory transfers. They
  // never emit a discard event and cannot spend the turn's category.
  const settlement=(i:number)=>t.deaths.some(d=>d.victim===s.owner&&i>=d.stop ||
    d.credit===s.owner&&i>=d.start&&i<d.stop);
  for(const [i,m] of t.transfers.entries())if(m.dst===trash&&!settlement(i)&&[hand(s.owner),gear(s.owner),delay(s.owner),stored(s.owner)].includes(m.src)&&
    !(m.id===recast&&[hand(s.owner),stored(s.owner)].includes(m.src)))
    used.add(families[catalog[m.id][1]]);
  return names.every(f=>used.has(f)===t.flags.includes(key+"/"+f));
}
export function chenFlip(t:Frame,i:number){
  const done=t.pilot.chenJournal.find(e=>e.kind===2&&e.owner===i&&e.card>0&&!!catalog[e.card-1]&&catalog[e.card-1][2]%2===1);
  return done===undefined?undefined:done.card-1;
}
export function chenMatches(s:Frame,t:Frame,c:Command){
  const p=s.pilot,q=t.pilot;
  if(p.chenPending.length>1||q.chenPending.length>1||p.chenRewards.length>1||q.chenRewards.length>1||q.chenJournal.length>4)return false;
  if(!categoryMatches(s,t,c))return false;
  const ask=c.kind===1&&c.name===key;
  if(ask){
    if(!owner(s)||s.phase!==3||s.actor!==s.owner||q.tag!=="chenPay"||t.prompt!==2||t.actor!==s.owner||
      !same(q.chenCards,pay(s))||t.count!==q.chenCards.length+1)return false;
  }else if(q.tag==="chenPay")return false;
  if(q.tag!=="chenPay"&&q.chenCards.length)return false;
  const selectPay=p.tag==="chenPay"&&c.kind===0&&c.choice+1<s.count;
  if(selectPay){
    const id=p.chenCards[c.choice];
    if(!owner(s)||s.actor!==s.owner||s.phase!==3||!same(p.chenCards,pay(s))||s.count!==p.chenCards.length+1||
      id===undefined||q.tag!=="chenTarget"||t.prompt!==2||t.actor!==s.owner||q.chenPaid!==id+1||
      !same(q.chenTargets,targets(s))||t.count!==q.chenTargets.length+1)return false;
  }else if(q.tag==="chenTarget")return false;
  if(q.tag!=="chenTarget"&&(q.chenTargets.length||q.chenPaid!==0))return false;
  let active:ChenDingState|undefined=p.chenPending[0],reward:ChenReward|undefined=p.chenRewards[0],cursor=-1;
  const selected=p.tag==="chenTarget"&&c.kind===0&&c.choice+1<s.count;
  if(selected){
    const paid=p.chenPaid-1,target=p.chenTargets[c.choice];
    if(active||!owner(s)||s.actor!==s.owner||s.phase!==3||!pay(s).includes(paid)||!same(p.chenTargets,targets(s))||
      target===undefined||s.count!==p.chenTargets.length+1)return false;
    cursor=t.transfers.findIndex(m=>m.id===paid&&m.src===hand(s.owner)&&m.dst===trash&&!m.bottom);
    if(cursor<0||!t.flags.includes(key+"/"+families[catalog[paid][1]])&&s.turn===t.turn)return false;
    active={owner:s.owner,target,paid,card:0};
  }
  const wantedSwap=p.tag==="chenRetrial"&&c.kind===0?p.chenRetrials[c.choice]:0;
  if(p.tag==="chenRetrial"){
    if(!active||active.card===0||c.kind!==0||p.chenRetrials.length!==s.count||
      !same(p.chenRetrials,[...retrials(s),0])||wantedSwap===undefined)return false;
  }
  let started=false,swapped=false,finished=false,paidReward=false;
  for(const j of q.chenJournal){
    if(!Number.isInteger(j.start)||!Number.isInteger(j.end)||j.start<0||j.end<j.start||j.end>t.transfers.length||j.start<=cursor)return false;
    if(j.kind===3){
      if(paidReward||!reward||!equals(j,reward)||j.old!==reward.card||j.actor!==reward.target)return false;
      const actual=t.transfers.slice(j.start,j.end).filter(m=>m.src===deck&&m.dst===hand(j.target)).length;
      cursor=j.end-1;
      if(j.draw!==actual||actual>reward.wanted||
        actual<reward.wanted&&t.people[j.target].life!==2&&t.draw.length+t.discard.length>0)return false;
      reward=undefined;paidReward=true;continue;
    }
    if(!active||j.owner!==active.owner||j.target!==active.target||j.paid!==active.paid||j.card<=0||!catalog[j.card-1])return false;
    if(j.kind===0){
      if(started||active.card!==0||j.old!==0||j.actor!==active.owner||j.draw!==0)return false;
      const at=j.start;
      if(j.end!==at+1||t.transfers[at]?.src!==deck||t.transfers[at]?.dst!==table)return false;
      if(at<0||t.transfers[at].id!==j.card-1||t.transfers[at].bottom)return false;
      cursor=at;active={...active,card:j.card};started=true;
    }else if(j.kind===1){
      if(swapped||active.card===0||j.old!==active.card||wantedSwap!==j.card||j.actor!==s.actor||j.draw!==0)return false;
      const oldAt=j.start,newAt=oldAt+1,old=t.transfers[oldAt],replacement=t.transfers[newAt];
      const zone=s.people[s.actor].hand.includes(j.card-1)?"hand":"equipment";
      const discardOld=retrial(ghost(s),zone,catalog[j.card-1][2]%2===0)?.value==="discard";
      if(j.end!==newAt+1||!old||!replacement||j.card===j.old||old.id!==j.old-1||old.src!==table||old.dst!==(discardOld?trash:hand(s.actor))||old.bottom||replacement.id!==j.card-1||!(replacement.src===(zone==="hand"?hand(s.actor):gear(s.actor)))||replacement.dst!==table||replacement.bottom)return false;
      if(oldAt<0||newAt<0)return false;
      cursor=newAt;active={...active,card:j.card};swapped=true;
    }else if(j.kind===2){
      if(finished||active.card===0||j.card!==active.card||j.old!==active.card||j.actor!==active.owner)return false;
      if(j.start!==j.end)return false;
      const previous=t.transfers.slice(0,j.start).filter(m=>m.id===j.card-1).at(-1);
      if(previous?previous.dst!==table:!s.resolving.includes(j.card-1))return false;
      const red=catalog[j.card-1][2]%2===1,wounds=Math.max(0,s.people[j.target].cap-s.people[j.target].hp);
      if(j.draw!==(red?0:wounds))return false;
      if(!red){
        if(s.turn===t.turn&&!t.flags.includes(key+"/done/"+j.target))return false;
        if(j.draw>0){if(reward)return false;reward={...active,wanted:j.draw};}
      }
      active=undefined;finished=true;
    }else return false;
  }
  if(wantedSwap&&!swapped)return false;
  if(active?.card===0&&t.transfers.some((m,i)=>i>cursor&&m.src===deck&&m.dst===table))return false;
  if(active? q.chenPending.length!==1||!equals(active,q.chenPending[0]):q.chenPending.length!==0)return false;
  if(reward? q.chenRewards.length!==1||!equals(reward,q.chenRewards[0])||reward.wanted!==q.chenRewards[0].wanted:q.chenRewards.length!==0)return false;
  if(q.tag==="chenRetrial"){
    if(!active||active.card===0||t.prompt!==2||!same(q.chenRetrials,[...retrials(t),0])||q.chenRetrials.length!==t.count)return false;
  }else if(q.chenRetrials.length)return false;
  return true;
}
