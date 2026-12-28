import {comparisonRank} from "../intent.ts";
import {challengePrograms} from "../skill-dsl/installed.ts";
import type {Frame,Command} from "../kernel.ts";
import {roster,pilotRoster} from "../generated.ts";
import {hand,gear,delay,table,trash} from "../movement.ts";
import type {Ward as QianWard} from "../atomic/challenges.ts";
const {versionKey:version,key}=challengePrograms.find(a=>a.compare?.channel===2)!;
const tags=["qianTarget","qianOwner","qianPeer"],same=(x:unknown,y:unknown)=>JSON.stringify(x)===JSON.stringify(y);
const skills=new Map<string,readonly string[]>([...roster,...pilotRoster].map(h=>[h.name,h.skills]));
const targets=(s:Frame)=>s.people.flatMap((p,i)=>i!==s.owner&&p.life===0&&p.hand.length&&!skills.get(p.general)?.includes("谦节")?[i]:[]);
const ownsComparison=(s:Frame)=>s.people[s.owner]?.general===version&&s.people[s.owner].life===0&&!!s.people[s.owner].hand.length&&s.phase===3;
const quiet=(s:Frame,t:Frame)=>!t.transfers.length&&s.people.every((p,i)=>same(p.hand,t.people[i].hand)&&p.hp===t.people[i].hp);
const empty=(s:Frame)=>!s.pilot.qianTargets.length&&!s.pilot.qianCards.length&&!s.pilot.qianPending.length&&!s.pilot.qianResults.length;
const noCompare=(s:Frame)=>!tags.includes(s.pilot.tag)&&empty(s)&&s.pilot.qianRng===0;
const scope=(s:Frame)=>s.revision!==0&&s.people.some(p=>p.general===version)||noCompare(s)&&!s.pilot.qianWards.length&&!s.pilot.qianPrevented.length&&!s.pilot.qianExpired.length&&!s.pilot.qianLoss.length&&!s.pilot.qianDiscard.length&&!s.pilot.qianShieldTargets.length&&!s.pilot.qianShieldReceipt.length&&!s.pilot.qianAskedTurn&&!s.pilot.qianDoneTurn&&s.pilot.tag!=="qianShield";
function wards(s:Frame,t:Frame,added:QianWard|null){
 let live=s.people.map(p=>p.life!==2),owner=s.owner,turn=s.turn,active=added?[...s.pilot.qianWards.filter(w=>w.owner!==added.owner||w.source!==added.source),added]:s.pilot.qianWards.slice(),history=active.slice(),expired:(QianWard&{closed:number})[]=[];
 for(const tick of t.ticks){
  if(tick.kind===4){live[tick.value]=false;continue;}
  if(tick.kind!==0&&tick.kind!==1)continue;
  const ending=active.filter(w=>w.source===owner&&w.opened<turn);
  for(const w of ending)expired.push({...w,closed:turn});active=active.filter(w=>!ending.includes(w));
  if(tick.kind===0||live[tick.value]){owner=tick.value;turn++;}
 }
 if(!same(active,t.pilot.qianWards)||!same(expired,t.pilot.qianExpired))return false;
 return t.pilot.qianPrevented.every(hit=>hit.amount>0&&hit.turn>=s.turn&&hit.turn<=t.turn&&t.people[hit.owner]?.general===version&&
    history.some(w=>w.owner===hit.owner&&w.source===hit.source&&w.opened<=hit.turn&&!expired.some(x=>x.owner===w.owner&&x.source===w.source&&x.opened===w.opened&&x.closed<hit.turn)));
}
function ownerAt(s:Frame,t:Frame,number:number){
 let turn=s.turn,owner=s.owner,live=s.people.map(p=>p.life!==2);if(turn===number)return owner;
 for(const tick of t.ticks){if(tick.kind===4)live[tick.value]=false;
  else if(tick.kind===0||tick.kind===1&&live[tick.value]){turn++;owner=tick.value;if(turn===number)return owner;}}
 return -1;
}
function losses(s:Frame,t:Frame){
 const p=s.pilot.qianLoss,q=t.pilot.qianLoss,added=q.slice(p.length);
 if(!same(p,q.slice(0,p.length))||new Set(added.map(x=>x.index)).size!==added.length)return false;
 return added.every((r,i)=>{
  const m=t.transfers[r.index];
  return r.seq>(i?added[i-1].seq:p.at(-1)?.seq??0)&&r.revision===t.revision&&r.turn>=s.turn&&r.turn<=t.turn&&ownerAt(s,t,r.turn)===r.owner&&t.people[r.owner]?.general===version&&
    Number.isSafeInteger(r.actor)&&r.actor>=0&&r.actor<t.people.length&&(r.kind==="discard"&&r.actor===r.owner||r.kind==="take")&&m?.id===r.card&&m.dst===trash&&[hand(r.owner),gear(r.owner),delay(r.owner)].includes(m.src);
 });
}
const shieldTargets=(s:Frame)=>s.people.flatMap((p,i)=>i!==s.owner&&p.life===0?[i+1]:[]);
function shieldMenu(s:Frame){
 const p=s.pilot;if(p.tag!=="qianShield")return !p.qianShieldTargets.length;
 return s.phase===5&&s.actor===s.owner&&s.prompt===2&&s.people[s.owner]?.general===version&&s.people[s.owner].life===0&&
   p.qianAskedTurn===s.turn&&p.qianDoneTurn!==s.turn&&p.qianLoss.some(x=>x.owner===s.owner&&x.turn===s.turn)&&
   shieldTargets(s).length>0&&same(p.qianShieldTargets,[...shieldTargets(s),0])&&s.count===p.qianShieldTargets.length;
}
function shieldMatches(s:Frame,t:Frame,c:Command){
 const p=s.pilot,q=t.pilot;
 if(!shieldMenu(s)||!shieldMenu(t))return false;
 if(p.tag==="qianShield"){
  const target=p.qianShieldTargets[c.choice];if(c.kind!==0||target===undefined||q.qianDoneTurn!==s.turn||
   !same(q.qianShieldReceipt,[{owner:s.owner,turn:s.turn,target}]))return false;
 }else if(q.qianDoneTurn!==p.qianDoneTurn||q.qianShieldReceipt.length)return false;
 if(q.tag==="qianShield")return q.qianAskedTurn===t.turn&&p.qianAskedTurn!==t.turn&&(p.tag!=="qianShield"||t.turn>s.turn);
 return q.qianAskedTurn===p.qianAskedTurn;
}
export function qianGrant(s:Frame,t:Frame,c:Command,seat:number){
 return s.pilot.tag==="qianShield"&&shieldMatches(s,t,c)&&s.pilot.qianShieldTargets[c.choice]===seat+1;
}
export function qianMatches(s:Frame,t:Frame,c:Command){
 const p=s.pilot,q=t.pilot,tag=p.tag,next=q.tag,sameTurn=s.turn===t.turn&&s.owner===t.owner&&t.phase===3;
 if(!scope(s)||!scope(t)||!losses(s,t)||!shieldMatches(s,t,c))return false;
 const stable=()=>wards(s,t,null)&&q.qianDiscard.length===0;
 if(c.kind===1&&c.name===key)return stable()&&ownsComparison(s)&&s.actor===s.owner&&!s.flags.includes(key)&&targets(s).length>0&&
    p.qianPending.length===0&&quiet(s,t)&&sameTurn&&next==="qianTarget"&&t.actor===s.owner&&t.prompt===2&&
    same(q.qianTargets,targets(s))&&t.count===q.qianTargets.length+1&&!q.qianCards.length&&!q.qianPending.length&&!q.qianResults.length&&q.qianRng===0&&!t.flags.includes(key);
 if(tag==="qianTarget"){
  if(!stable()||!ownsComparison(s)||s.actor!==s.owner||s.prompt!==2||s.flags.includes(key)||c.kind!==0||
    !same(p.qianTargets,targets(s))||s.count!==p.qianTargets.length+1||p.qianPending.length!==0||!quiet(s,t)||!sameTurn)return false;
  if(c.choice===s.count-1)return noCompare(t)&&!t.flags.includes(key);
  const target=p.qianTargets[c.choice];
  return target!==undefined&&targets(s).includes(target)&&next==="qianOwner"&&t.actor===s.owner&&t.prompt===2&&
    t.flags.includes(key)&&same(q.qianPending,[{owner:s.owner,target,first:0}])&&!q.qianTargets.length&&
    same(q.qianCards,s.people[s.owner].hand)&&t.count===q.qianCards.length&&!q.qianResults.length&&q.qianRng===0;
 }
 if(tag==="qianOwner"||tag==="qianPeer"){
  const a=p.qianPending[0];
  if(!a||p.qianPending.length!==1||!ownsComparison(s)||a.owner!==s.owner||!targets(s).includes(a.target)||!s.flags.includes(key)||s.prompt!==2||
    c.kind!==0||s.actor!==(tag==="qianOwner"?s.owner:a.target)||!same(p.qianCards,s.people[s.actor].hand)||s.count!==p.qianCards.length)return false;
  const card=p.qianCards[c.choice];if(card===undefined)return false;
  if(tag==="qianOwner")return stable()&&a.first===0&&quiet(s,t)&&sameTurn&&next==="qianPeer"&&t.actor===a.target&&t.prompt===2&&
    t.flags.includes(key)&&same(q.qianPending,[{...a,first:card+1}])&&!q.qianTargets.length&&same(q.qianCards,s.people[a.target].hand)&&
    t.count===q.qianCards.length&&!q.qianResults.length&&Number.isSafeInteger(q.qianRng)&&q.qianRng>=0&&q.qianRng<4294967296;
  const first=a.first-1;if(a.first<=0||first===card||!s.people[a.owner].hand.includes(first)||tags.includes(next)||q.qianPending.length||q.qianTargets.length||q.qianCards.length||q.qianRng!==0||
   !Number.isSafeInteger(p.qianRng)||p.qianRng<0||p.qianRng>=4294967296)return false;
  const ar=comparisonRank(s,a.owner,first),br=comparisonRank(s,a.target,card);
  const result={owner:a.owner,target:a.target,cards:[first,card],ranks:[ar,br],winner:ar===br?0:(ar>br?a.owner:a.target)+1,loser:ar===br?0:(ar>br?a.target:a.owner)+1};
  const move=(id:number,src:number,dst:number)=>({id,src,dst,bottom:false});
  if(!same(q.qianResults,[result])||!same(t.transfers.slice(0,4),[move(first,hand(a.owner),table),move(card,hand(a.target),table),move(first,table,trash),move(card,table,trash)])||
    s.turn===t.turn&&!t.flags.includes(key))return false;
  if(ar>br)return wards(s,t,{owner:a.owner,source:a.target,opened:s.turn})&&!q.qianDiscard.length;
  if(!wards(s,t,null)||s.book.some(r=>r.point==="@discardable"))return false;
  const pool=[...s.people[a.owner].hand.filter(x=>x!==first),...s.people[a.owner].equipment];
  if(!pool.length)return !q.qianDiscard.length;
  const rng=(Math.imul(1664525,p.qianRng)+1013904223)>>>0,discard=pool[Math.floor(rng/4294967296*pool.length)],r=q.qianDiscard[0];
  return q.qianDiscard.length===1&&r.owner===a.owner&&r.card===discard&&r.rngBefore===p.qianRng&&r.rngAfter===rng&&
   q.qianLoss.slice(p.qianLoss.length).some(x=>x.owner===a.owner&&x.card===discard&&x.turn===s.turn&&x.kind==="discard");
 }
 return stable()&&!p.qianPending.length&&!p.qianTargets.length&&!p.qianCards.length&&noCompare(t)&&(s.turn!==t.turn||s.flags.includes(key)===t.flags.includes(key));
}
