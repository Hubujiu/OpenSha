import type {Frame,Command} from "../kernel.ts";
import {catalog} from "../generated.ts";
import {hand,trash,deck} from "../movement.ts";
const v="msgs-1532-classic",gui=v+"/sk-1549",jiyu=v+"/sk-1550";
const unique=(xs:readonly number[])=>new Set(xs).size===xs.length;
const same=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((n,i)=>n===b[i]);
const owner=(s:Frame)=>s.people[s.owner]?.general===v && s.people[s.owner].life===0;
const targets=(s:Frame)=>s.people.flatMap((p,i)=>p.life===0&&p.hand.length&&!s.flags.includes("jiyu/target/"+i)?[i]:[]);
const guiReady=(s:Frame)=>owner(s)&&s.phase===5&&s.actor===s.owner&&s.pilot.sunLiuScraps.length>=2&&
  unique(s.pilot.sunLiuScraps.map(i=>catalog[i][2]))&&!s.flags.includes(gui);
function cardAt(s:Frame,c:Command){
  const ids=s.pilot.sunLiuCards,card=ids[c.choice],p=s.people[s.actor];
  if(s.pilot.tag!=="sunLiuPay"||s.prompt!==2||s.phase!==3||!owner(s)||c.kind!==0||
    s.flags.includes("jiyu/stop")||!targets(s).includes(s.actor)||!p||!same(ids,p.hand)||ids.length!==s.count||
    card===undefined||!catalog[card])return;
  return card;
}
export function sunLiuFlip(s:Frame,c:Command,i:number){
  const card=cardAt(s,c);
  return i===s.owner&&card!==undefined&&catalog[card][2]===0?card:undefined;
}
export function sunLiuMatches(s:Frame,t:Frame,c:Command){
  let scraps=s.turn===t.turn&&s.people[s.owner]?.general===v?s.pilot.sunLiuScraps:[];
  if(s.turn===t.turn&&owner(s)&&s.phase===4&&s.actor===s.owner&&s.prompt===4&&c.kind===5){
    const id=c.costs[0];
    if(id===undefined||!t.transfers.some(m=>m.id===id&&m.src===hand(s.owner)&&m.dst===trash&&!m.bottom))return false;
    scraps=[...scraps,id];
  }
  if(!same(scraps,t.pilot.sunLiuScraps))return false;
  const ask=c.kind===1&&c.name===jiyu;
  if(ask){
    if(!owner(s)||s.phase!==3||s.actor!==s.owner||t.pilot.tag!=="sunLiuTarget"||t.prompt!==2||
      t.actor!==s.owner||!same(t.pilot.sunLiuTargets,targets(s))||t.count!==t.pilot.sunLiuTargets.length+1)return false;
  }else if(t.pilot.tag==="sunLiuTarget")return false;
  if(t.pilot.tag!=="sunLiuTarget"&&t.pilot.sunLiuTargets.length)return false;
  const select=s.pilot.tag==="sunLiuTarget"&&c.kind===0&&c.choice+1<s.count;
  if(select){
    const target=s.pilot.sunLiuTargets[c.choice];
    if(!owner(s)||s.actor!==s.owner||s.phase!==3||!same(s.pilot.sunLiuTargets,targets(s))||
      s.count!==s.pilot.sunLiuTargets.length+1||target===undefined||t.pilot.tag!=="sunLiuPay"||t.prompt!==2||
      t.actor!==target||t.owner!==s.owner||!same(t.pilot.sunLiuCards,s.people[target].hand)||t.count!==t.pilot.sunLiuCards.length)return false;
  }else if(t.pilot.tag==="sunLiuPay")return false;
  if(t.pilot.tag!=="sunLiuPay"&&t.pilot.sunLiuCards.length)return false;
  if(s.pilot.tag==="sunLiuPay"){
    const card=cardAt(s,c);if(card===undefined)return false;
    if(t.transfers.filter(m=>m.id===card&&m.src===hand(s.actor)&&m.dst===trash&&!m.bottom).length!==1)return false;
    const loss=t.people[s.actor].changes.filter(d=>d.kind===1);
    if(catalog[card][2]===0? !same(loss.map(d=>d.amount),[1]):loss.length!==0)return false;
    if(s.turn===t.turn&&(!t.flags.includes(jiyu)||!t.flags.includes("jiyu/target/"+s.actor)||
       !t.flags.includes("jiyu/"+s.owner+"/"+catalog[card][2])))return false;
  }
  if(t.pilot.tag==="sunLiuGui"){
    if(!guiReady(t)||t.prompt!==2||t.count!==2+Number(t.people[t.owner].hp<t.people[t.owner].cap))return false;
  }
  if(s.pilot.tag==="sunLiuGui"){
    if(!guiReady(s)||c.kind!==0||s.count!==2+Number(s.people[s.owner].hp<s.people[s.owner].cap))return false;
    const draws=t.transfers.filter(m=>m.src===deck&&m.dst===hand(s.owner)).length;
    const heals=t.people[s.owner].changes.filter(d=>d.kind===2).map(d=>d.amount);
    if(c.choice===0){if(draws!==Math.min(1,s.draw.length+s.discard.length)||heals.length)return false;}
    else if(c.choice===1&&s.count===3){if(draws||!same(heals,[1]))return false;}
    else if(c.choice+1!==s.count||draws||heals.length)return false;
  }
  return true;
}
