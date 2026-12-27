import {certify} from "../engine/kernel.ts";
import {catalog} from "../engine/generated.ts";
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const setSame=(a,b)=>a.length===new Set(a).size&&b.length===new Set(b).size&&a.length===b.length&&a.every(i=>b.includes(i));
const damage=f=>f.people.flatMap((p,i)=>p.changes.some(c=>c.kind===0&&c.amount>0)?[i]:[]);
const play=(f,w)=>f.turn===w.turn&&f.owner===w.source&&f.phase===3;
const mark=w=>"msgs-2593-classic/sk-2659/seen/"+w.sourceSeq;
export function phaseHurt(sample){
  const {window:w,prefix,sourcePair:p}=sample;
  if(!prefix.length||!play(prefix[0].entry.next,w)||!prefix[0].entry.next.ticks.some(t=>t.kind===2&&t.value===3)||damage(prefix[0].entry.next).length)return null;
  const hurt=new Set();
  for(let i=1;i<prefix.length;i++){
    const q=prefix[i];
    if(!same(prefix[i-1].entry.next,q.before)||!play(q.before,w)||!play(q.entry.next,w)||q.entry.next.ticks.some(t=>t.kind===2&&t.value===3))return null;
    for(const id of damage(q.entry.next))hurt.add(id);
  }
  return same(prefix.at(-1).entry.next,p.before)&&play(p.before,w)?[...hurt]:null;
}
function expectTargets(s,c,card,actor){
  const living=s.people.flatMap((p,i)=>p.life!==2?[i]:[]),face=catalog[card][0];
  if(face==="五谷丰登")return living;
  if(face==="桃园结义")return living.filter(i=>s.people[i].hp<s.people[i].cap);
  if(["南蛮入侵","万箭齐发"].includes(face))return living.filter(i=>i!==actor);
  if(face==="借刀杀人")return c.targets.length?[c.targets[0]]:[];
  return c.targets.length?c.targets:[actor];
}
function certified(p){try{certify(p.before,p.entry.next,p.entry.action);return true;}catch{return false;}}
function sameWindow(a,b){return a&&b&&a.owner===b.owner&&a.source===b.source&&a.card===b.card&&a.sourceSeq===b.sourceSeq&&a.turn===b.turn&&same(a.targets,b.targets)&&same(a.eligible,b.eligible);}
export function checkZhongWitness(sample){
  const {window:w,sourcePair:p,choicePair:q,journal:j,prefix}=sample,hurt=phaseHurt(sample);
  if(hurt===null||!setSame(hurt,w.hurt)||!prefix.every(certified)||!certified(p))return false;
  const before=p.before,next=p.entry.next,c=p.entry.action,source=before.people[w.source],owner=before.people[w.owner];
  if(!catalog[w.card]||catalog[w.card][2]!==0||!source||!owner||owner.general!=="msgs-2593-classic"||owner.life!==0||
     w.source===w.owner||!Number.isSafeInteger(w.sourceSeq)||w.sourceSeq<=0||w.checkedSeq<w.sourceSeq||
     c.kind!==2||c.actor!==w.source||c.name!==""||!same(c.costs,[w.card])||
     !p.entry.next.transfers.some(m=>m.id===w.card&&(m.src===3+4*w.source||m.src===4+4*w.source)&&m.dst===2&&!m.bottom)||
     !setSame(w.targets,expectTargets(before,c,w.card,w.source))||
     !setSame(w.alive,w.targets.filter(i=>next.people[i]?.life===0)))return false;
  const eligible=w.targets.filter(i=>w.alive.includes(i)&&(!hurt.includes(w.owner)||!hurt.includes(i)));
  if(!same(eligible,w.eligible)||w.offered!==(eligible.length>0))return false;
  if(!w.offered)return q===null&&j===null;
  if(!q||!j||!sameWindow(w,j)||!same(p.entry.next,q.before)||!certified(q))return false;
  const t=q.entry.next,a=q.entry.action;
  if(q.before.prompt!==2||q.before.actor!==w.owner||q.before.count!==eligible.length+1||a.actor!==w.owner||
     a.kind!==0||a.choice<0||a.choice>=q.before.count||q.before.flags.includes(mark(w))||
     t.turn===w.turn&&!t.flags.includes(mark(w))||!Number.isInteger(j.start)||!Number.isInteger(j.end)||
     j.start<0||j.end<j.start||j.end>t.transfers.length)return false;
  const picked=a.choice===eligible.length?null:eligible[a.choice];
  if(picked!==j.target)return false;
  if(picked===null)return j.draw===0&&j.start===j.end;
  const slice=t.transfers.slice(j.start,j.end),expected=Math.min(1,q.before.draw.length+q.before.discard.length);
  return j.draw===expected&&slice.filter(m=>m.src===0&&m.dst===3+4*picked&&!m.bottom).length===expected&&
    slice.every(m=>m.src===0&&m.dst===3+4*picked&&!m.bottom||m.src===1&&m.dst===0);
}
