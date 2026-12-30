import {retrial} from "./queries.ts";
import {committedCosts} from "./use-history.ts";
import {sequenceById} from "../skill-dsl/sequence-book.ts";
import type {Frame,Command} from "../kernel.ts";
import type {Effect,Game} from "../model.ts";
import {catalog} from "../generated.ts";
import {frameSuit,visible} from "../intent.ts";
import {hand,gear,delay,stored,deck,table,trash} from "../movement.ts";
import type {PendingJudgment,JudgmentReward,JudgmentEntry,OrientationTicket,OrientationResult} from "./judgment-ledger.ts";
import type {PaidJudgment,Orientation} from "../skill-dsl/judgments.ts";
import {judgmentPrograms} from "../skill-dsl/installed.ts";
import {trialFor,trialAction,orientationFor,orientationEvent,judgmentById,statusMark,
  familyMark,familyOf,unusedFamily,woundedSeat,finalColor,drawJudgment,excludeSeat,pendingSeat} from "../skill-dsl/judgment-book.ts";

type Ledger={
  program:number;cards:number[];targets:number[];paid:number;retrials:number[];
  pending:PendingJudgment[];rewards:JudgmentReward[];journal:JudgmentEntry[];
  issued:OrientationTicket[];waiting:OrientationTicket[];answered:OrientationResult[];current:number;clock:number;
};
const paidPrograms=judgmentPrograms.filter((a):a is PaidJudgment=>a.judgmentRule==="paid");
export function judgmentTag(g:Game,e?:Effect){
  if(e?.kind==="judgment")return e.stage==="price"?"judgmentPay":e.stage==="target"?"judgmentTarget":
    e.stage==="answer"?"judgmentStatus":"";
  return e?.kind==="swapJudge"&&g.pendingJudgment?.card===e.old+1?"judgmentRetrial":"";
}
export function judgmentView(g:Game,first?:Effect):Ledger{
  const q=g.prompt,tag=judgmentTag(g,first);
  const r:Ledger={program:0,cards:[],targets:[],paid:0,retrials:[],
    pending:g.pendingJudgment?[g.pendingJudgment]:[],rewards:g.judgmentReward?[g.judgmentReward]:[],
    journal:g.judgmentJournal??[],issued:g.issuedStatus??[],waiting:g.statusTickets??[],
    answered:g.statusResults??[],current:0,clock:g.players.some(p=>orientationFor(p.general?.versionKey))?g.sequence:0};
  for(const t of r.issued){
    const e=g.events.find(v=>v.seq===t.seq);
    if(!e||e.type!==t.kind||e.actor!==t.actor||e.active!==t.active||e.turn!==t.turn)
      throw Error("Detached status event");
  }
  if(!tag)return r;
  if(q?.kind!=="pick")throw Error("Missing judgment choice");
  if(first?.kind==="swapJudge"){
    const p=g.pendingJudgment!;
    r.program=p.program;
    r.retrials=q.options.map(({card,steps},i)=>{
      const last=i+1===q.options.length,e=steps[0],next=steps[last?0:1];
      if(next?.kind!=="replaceJudge"||next.judge.reason!=="paidJudgment"||next.judge.program!==r.program||
        next.judge.actor!==p.target||next.judge.source!==p.owner||next.revealed!==(last?first.old:card)||
        steps.length!==(last?1:2)||(!last&&(e.kind!=="swapJudge"||e.actor!==q.actor||
        e.old!==first.old||e.card!==card)))throw Error("Foreign judgment replacement");
      return last?0:card!+1;
    });
    return r;
  }
  if(first?.kind!=="judgment"||first.actor!==q.actor)throw Error("Invalid judgment owner");
  r.program=first.program;
  const a=judgmentById(first.program);
  if(!a||a.versionKey!==g.players[q.actor]?.general?.versionKey||
    (a.judgmentRule==="orientation")!==(first.stage==="answer"))throw Error("Foreign judgment program");
  for(const [i,o] of q.options.entries()){
    if(first.stage!=="answer"&&i+1===q.options.length){
      if(o.steps.length||o.card!=null||o.target!=null)throw Error("Invalid judgment cancellation");
      continue;
    }
    const e=o.steps[0];
    if(o.steps.length!==1||e?.kind!=="judgment"||e.program!==r.program||e.actor!==q.actor||
      e.stage!==first.stage)throw Error("Mixed judgment choice");
    if(e.stage==="price"&&e.card===o.card)r.cards.push(e.card);
    else if(e.stage==="target"&&first.stage==="target"&&e.target===o.target&&e.seq===g.sequence&&e.card===first.card){
      r.targets.push(e.target);r.paid=e.card+1;
    }else if(e.stage==="answer"&&first.stage==="answer"&&q.options.length===2&&e.seq===first.seq&&e.accept===(i===0))
      r.current=e.seq;
    else throw Error("Invalid judgment continuation");
  }
  return r;
}
const ledger=(s:Frame):Ledger=>s.pilot.judgment;
const names=["基本","锦囊","装备"];
const same=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((x,i)=>x===b[i]);
const equals=(a:PendingJudgment,b:PendingJudgment)=>a.program===b.program&&a.owner===b.owner&&a.target===b.target&&a.paid===b.paid&&a.card===b.card;
const owns=(s:Frame,i:number,a:PaidJudgment|Orientation)=>{
  const p=s.people[i];
  return p?.general===a.versionKey&&p.life===0&&visible(s,p,i).includes(a.key);
};
const pay=(s:Frame,a:PaidJudgment)=>s.people[s.owner].hand.filter(i=>unusedFamily(a,s.flags,familyOf(catalog[i][1])));
const targets=(s:Frame,a:PaidJudgment)=>s.people.flatMap((p,i)=>p.life===0&&woundedSeat(a,s.flags,s.owner,i,p.hp,p.cap)?[i]:[]);
const skillsAt=(s:Frame)=>visible(s,s.people[s.actor],s.actor);
function retrials(s:Frame){
  const p=s.people[s.actor];
  if(!p||p.life!==0)return [];
  const pool=[...p.hand,...p.equipment],skills=skillsAt(s);
  const options=pool.map(id=>retrial(skills,p.hand.includes(id)?"hand":"equipment",frameSuit(s,s.actor,id)%2===0));
  const first=options.find(x=>x!==undefined);
  const ids=first?pool.filter((_,i)=>options[i]?.id===first.id):skills.includes("鬼道")?
    pool.filter(id=>frameSuit(s,s.actor,id)%2===0):[];
  return ids.map(x=>x+1);
}
function familyMarks(s:Frame,a:PaidJudgment){
  return names.filter(f=>!unusedFamily(a,s.flags,f));
}
// Match recordFamily's play events. Rescue and borrowed attacks commit
// a play. A counter records a response only. A forced attack may have
// no physical card, while equipment and ordinary returned cards do.
function playedFamily(s:Frame,t:Frame,c:Command){
  if(c.actor!==s.owner||c.kind===6&&s.demand===3)return;
  // Earlier editions only recorded plays made while already alive.
  if(c.kind===6&&s.demand===4&&s.patient===c.actor&&s.ruleEdition!==1)return;
  // An intervention can commit a virtual rescue with no use material.
  // Sequence settlement checks the exact cards, suits and target.
  const m=s.series?.menu,r=t.series?.notice;
  if(c.kind===0&&m?.stage==="pay"&&m.helper===c.actor&&r?.id===m.id&&r.helper===c.actor){
    const a=sequenceById(m.id);
    if(a?.sequence==="intervention"&&r.face===a.rescue[2]&&r.branch===a.rescue[3]){
      const face=catalog.find(x=>x[0]===r.face);
      if(face)return familyOf(face[1]);
    }
  }
  const costs=committedCosts(s,t,c);
  if(!costs)return;
  if(c.kind===0&&s.followUps.includes(c.choice))return "基本";
  const face=c.kind!==0&&c.name?catalog.find(x=>x[0]===c.name):catalog[costs[0]];
  if(face)return familyOf(face[1]);
}
function categoryMatches(a:PaidJudgment,s:Frame,t:Frame,c:Command){
  if(t.turn!==s.turn||t.people[t.owner]?.general!==a.versionKey||s.people[s.owner]?.general!==a.versionKey)
    return familyMarks(t,a).length===0;
  if(!visible(s,s.people[s.owner],s.owner).includes(a.key))
    return names.every(f=>unusedFamily(a,s.flags,f)===unusedFamily(a,t.flags,f));
  const used=new Set(familyMarks(s,a)),played=playedFamily(s,t,c);
  if(played)used.add(played);
  const recast=c.kind===3&&c.actor===s.owner&&c.costs.length===1?c.costs[0]:undefined;
  // Estate cleanup and the lord's penalty are inventory transfers. They
  // never emit a discard event and cannot spend the turn's category.
  const settlement=(i:number)=>t.deaths.some(d=>d.victim===s.owner&&i>=d.stop ||
    d.credit===s.owner&&i>=d.start&&i<d.stop);
  for(const [i,m] of t.transfers.entries())if(m.dst===trash&&!settlement(i)&&[hand(s.owner),gear(s.owner),delay(s.owner),stored(s.owner)].includes(m.src)&&
    !(m.id===recast&&[hand(s.owner),stored(s.owner)].includes(m.src)))
    used.add(familyOf(catalog[m.id][1]));
  return names.every(f=>used.has(f)===t.flags.includes(familyMark(a,f)));
}

function won(s:Frame,a:PaidJudgment,j:JudgmentEntry){
  return !!catalog[j.card-1]&&!!s.people[j.target]&&finalColor(a,frameSuit(s,j.target,j.card-1)%2===0);
}
export function judgmentFlip(s:Frame,t:Frame,i:number){
  const a=trialFor(s.people[i]?.general);
  const done=a&&ledger(t).journal.find(j=>j.program===a.id&&j.kind===2&&j.owner===i&&j.card>0&&!won(s,a,j));
  return done===undefined?undefined:done.card-1;
}
function shape(s:Frame){
  const p=ledger(s),a=trialFor(s.people[s.owner]?.general),tag=s.pilot.tag;
  if(p.pending.length>1||p.rewards.length>1||p.journal.length>4)return false;
  if([...p.pending,...p.rewards].some(x=>x.program!==a?.id||x.owner!==s.owner||!s.people[x.target]||
      !catalog[x.paid]||x.card!==0&&!catalog[x.card-1]))return false;
  if((tag!=="judgmentPay"&&p.cards.length)||(tag!=="judgmentTarget"&&(p.targets.length||p.paid!==0))||
    tag!=="judgmentRetrial"&&p.retrials.length||tag!=="judgmentStatus"&&p.current!==0)return false;
  if(tag==="judgmentStatus"){
    const b=orientationFor(s.people[s.actor]?.general);
    return !!b&&p.program===b.id&&s.prompt===2&&s.count===2&&p.current>0&&
      p.waiting.some(r=>r.owner===s.actor&&r.seq===p.current&&live(s,r));
  }
  if(!["judgmentPay","judgmentTarget","judgmentRetrial"].includes(tag))return p.program===0;
  if(!a||p.program!==a.id||s.prompt!==2)return false;
  if(tag==="judgmentRetrial")return !!p.pending[0]?.card&&s.count===p.retrials.length&&s.count>1&&
    same(p.retrials,[...retrials(s),0]);
  if(!owns(s,s.owner,a)||s.phase!==3||s.actor!==s.owner||!targets(s,a).length||!pay(s,a).length)return false;
  if(tag==="judgmentPay")return same(p.cards,pay(s,a))&&s.count===p.cards.length+1;
  return pay(s,a).includes(p.paid-1)&&same(p.targets,targets(s,a))&&s.count===p.targets.length+1;
}
function paidMatches(s:Frame,t:Frame,c:Command){
  const p=ledger(s),q=ledger(t),a=trialFor(s.people[s.owner]?.general);
  const asked=c.kind===1?trialAction(c.name):undefined;
  if(asked&&asked!==a)return false;
  if(!a)return !q.journal.length&&!q.rewards.length&&!q.pending.length&&
    !["judgmentPay","judgmentTarget","judgmentRetrial"].includes(t.pilot.tag);
  const ask=!!asked;
  if(ask!==(t.pilot.tag==="judgmentPay")||ask&&(!owns(s,s.owner,a)||s.phase!==3||s.actor!==s.owner||
    t.actor!==s.owner||!same(q.cards,pay(s,a))))return false;
  const selectPay=s.pilot.tag==="judgmentPay"&&c.kind===0&&c.choice+1<s.count;
  if(selectPay!==(t.pilot.tag==="judgmentTarget")||selectPay&&(t.actor!==s.owner||
    q.paid!==p.cards[c.choice]+1||!same(q.targets,targets(s,a))))return false;
  let active:PendingJudgment|undefined=p.pending[0],reward:JudgmentReward|undefined=p.rewards[0],cursor=-1;
  const selected=s.pilot.tag==="judgmentTarget"&&c.kind===0&&c.choice+1<s.count;
  if(selected){
    const paid=p.paid-1,target=p.targets[c.choice];
    if(active||!owns(s,s.owner,a)||s.actor!==s.owner||s.phase!==3||!pay(s,a).includes(paid)||!same(p.targets,targets(s,a))||
      target===undefined||s.count!==p.targets.length+1)return false;
    cursor=t.transfers.findIndex(m=>m.id===paid&&m.src===hand(s.owner)&&m.dst===trash&&!m.bottom);
    if(cursor<0||!t.flags.includes(familyMark(a,familyOf(catalog[paid][1])))&&s.turn===t.turn)return false;
    active={program:a.id,owner:s.owner,target,paid,card:0};
  }
  const wantedSwap=s.pilot.tag==="judgmentRetrial"&&c.kind===0?p.retrials[c.choice]:0;
  if(s.pilot.tag==="judgmentRetrial"){
    if(!active||active.card===0||c.kind!==0||p.retrials.length!==s.count||
      !same(p.retrials,[...retrials(s),0])||wantedSwap===undefined)return false;
  }
  let started=false,swapped=false,finished=false,paidReward=false;
  for(const j of q.journal){
    if(j.program!==a.id||!Number.isInteger(j.start)||!Number.isInteger(j.end)||j.start<0||j.end<j.start||j.end>t.transfers.length||j.start<=cursor)return false;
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
      const discardOld=retrial(skillsAt(s),zone,frameSuit(s,s.actor,j.card-1)%2===0)?.value==="discard";
      if(j.end!==newAt+1||!old||!replacement||j.card===j.old||old.id!==j.old-1||old.src!==table||old.dst!==(discardOld?trash:hand(s.actor))||old.bottom||replacement.id!==j.card-1||!(replacement.src===(zone==="hand"?hand(s.actor):gear(s.actor)))||replacement.dst!==table||replacement.bottom)return false;
      if(oldAt<0||newAt<0)return false;
      cursor=newAt;active={...active,card:j.card};swapped=true;
    }else if(j.kind===2){
      if(finished||active.card===0||j.card!==active.card||j.old!==active.card||j.actor!==active.owner)return false;
      if(j.start!==j.end)return false;
      const previous=t.transfers.slice(0,j.start).filter(m=>m.id===j.card-1).at(-1);
      if(previous?previous.dst!==table:!s.resolving.includes(j.card-1))return false;
      const win=won(s,a,j),wounds=drawJudgment(a,s.people[j.target].hp,s.people[j.target].cap);
      if(j.draw!==(win?wounds:0))return false;
      if(win){
        if(s.turn===t.turn&&!t.flags.includes(excludeSeat(a,j.target)))return false;
        if(j.draw>0){if(reward)return false;reward={...active,wanted:j.draw};}
      }
      active=undefined;finished=true;
    }else return false;
  }
  if(wantedSwap&&!swapped)return false;
  if(active?.card===0&&t.transfers.some((m,i)=>i>cursor&&m.src===deck&&m.dst===table))return false;
  if(active? q.pending.length!==1||!equals(active,q.pending[0]):q.pending.length!==0)return false;
  if(reward? q.rewards.length!==1||!equals(reward,q.rewards[0])||reward.wanted!==q.rewards[0].wanted:q.rewards.length!==0)return false;
  if(s.turn===t.turn&&t.people.some((_,i)=>{
    const old=s.flags.includes(excludeSeat(a,i)),done=q.journal.some(j=>j.kind===2&&j.target===i&&won(s,a,j));
    return (old||done)!==t.flags.includes(excludeSeat(a,i))||
      (active?.target===i)!==t.flags.includes(pendingSeat(a,i));
  }))return false;
  return true;
}

type Change=Pick<OrientationTicket,"actor"|"edit"|"kind"|"active">;
function changes(s:Frame,t:Frame){
  const out:Change[]=[];
  t.people.forEach((p,actor)=>{
    let {faceDown,linked}=s.people[actor].status;
    p.edits.forEach(({kind},edit)=>{
      const down=faceDown,chain=linked;
      if(kind===0)linked=!linked;
      if(kind===1||kind===6)linked=false;
      if(kind===2||kind===6)faceDown=false;
      if([4,5,7,8,9].includes(kind))faceDown=!faceDown;
      if(faceDown!==down)out.push({actor,edit,kind:"flip",active:faceDown});
      if(linked!==chain)out.push({actor,edit,kind:"link",active:linked});
    });
  });
  return out;
}
function live(s:Frame,r:OrientationTicket){
  const a=orientationFor(s.people[r.owner]?.general);
  return !!a&&a.id===r.program&&owns(s,r.owner,a)&&s.people[r.actor]?.life===0&&s.turn===r.turn&&
    !s.flags.includes(statusMark(a,r.seq))&&!!orientationEvent(a,r.kind,r.active);
}
const changeEq=(r:Change,x:Change)=>r.actor===x.actor&&r.edit===x.edit&&r.kind===x.kind&&r.active===x.active;
const ticketEq=(r:OrientationTicket,x:OrientationTicket)=>changeEq(r,x)&&r.owner===x.owner&&r.seq===x.seq&&
  r.program===x.program&&r.turn===x.turn;
function issueMatches(s:Frame,t:Frame){
  const p=ledger(s),q=ledger(t);
  if(!Number.isSafeInteger(q.clock)||q.clock<p.clock)return false;
  if(!t.people.some(x=>orientationFor(x.general)))return q.clock===0&&!q.issued.length&&!p.waiting.length;
  const edits=changes(s,t);
  for(const [i,r] of q.issued.entries()){
    const a=orientationFor(t.people[r.owner]?.general);
    if(!a||r.program!==a.id||!Number.isSafeInteger(r.seq)||r.seq<=p.clock||r.seq>q.clock||
      r.turn<s.turn||r.turn>t.turn||!orientationEvent(a,r.kind,r.active)||!edits.some(x=>changeEq(r,x))||
      !owns(s,r.owner,a)&&!owns(t,r.owner,a))return false;
    for(const u of q.issued.slice(0,i)){
      if(u.seq>r.seq||u.turn>r.turn||changeEq(u,r)!==(u.seq===r.seq)||u.seq===r.seq&&u.owner>=r.owner)return false;
    }
  }
  // A change observed continuously across the step cannot silently lose its window.
  return t.people.every((x,owner)=>{
    const a=orientationFor(x.general);
    return !a||!owns(s,owner,a)||!owns(t,owner,a)||edits.every(e=>!orientationEvent(a,e.kind,e.active)||
      q.issued.some(r=>r.owner===owner&&changeEq(r,e)));
  });
}
function statusMatches(s:Frame,t:Frame,c:Command){
  if(!issueMatches(s,t))return false;
  const p=ledger(s),q=ledger(t),list=[...p.waiting,...q.issued];
  let used=false;
  for(const x of q.answered){
    const i=list.findIndex(u=>u.owner===x.owner&&u.seq===x.seq);
    if(i<0||!Number.isSafeInteger(x.start)||!Number.isSafeInteger(x.stop)||x.start<0||
      x.start>x.stop||x.stop>t.transfers.length)return false;
    const [r]=list.splice(i,1);
    if(x.result==="expired"){
      if(live(t,r)||x.start!==x.stop||r.owner===s.actor&&p.current===x.seq)return false;
      continue;
    }
    const a=orientationFor(s.people[s.actor]?.general);
    if(!a||used||s.pilot.tag!=="judgmentStatus"||p.current!==r.seq||s.actor!==r.owner||!live(s,r)||
      c.kind!==0||c.choice>1||x.start!==0||s.turn===t.turn&&!t.flags.includes(statusMark(a,r.seq)))return false;
    used=true;
    if(c.choice===1){
      if(x.result!=="decline"||x.stop!==0)return false;
    }else{
      const moves=t.transfers.slice(0,x.stop);
      if(x.result!=="accept"||!moves.every(m=>!m.bottom&&
        (m.src===trash&&m.dst===deck||m.src===deck&&m.dst===hand(r.actor))))return false;
      const n=moves.filter(m=>m.src===deck).length;
      if(n!==Math.min(a.grant[3],s.draw.length+s.discard.length))return false;
    }
  }
  return used===(s.pilot.tag==="judgmentStatus")&&list.length===q.waiting.length&&
    list.every((r,i)=>ticketEq(r,q.waiting[i]));
}
export function judgmentMatches(s:Frame,t:Frame,c:Command){
  return shape(s)&&shape(t)&&paidPrograms.every(a=>categoryMatches(a,s,t,c))&&paidMatches(s,t,c)&&statusMatches(s,t,c);
}
