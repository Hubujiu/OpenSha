import type {Command,Frame} from "../kernel.ts";
import type {Game,Effect} from "../model.ts";
import type {Reuse,Clear,DelayProgram} from "../skill-dsl/delays.ts";
import type {DelayAim,DelayAttack,DelayResult,ReuseTicket} from "./delay-ledger.ts";
import {clearFor,delayById,reuseFor,delayKind,availableDelay,discardOrigin,finishMark,issuedMark,
  judgeOpening,rewardMiss,startMark,ticketMark} from "../skill-dsl/delay-book.ts";
import {frameSuit,rangeProfile,rulesView,visible} from "../intent.ts";
import {decide} from "../ruleset/permissions.ts";
import {prohibits} from "./queries.ts";
import {catalog} from "../generated.ts";
import {deck,delay,hand,table,trash} from "../movement.ts";

type Window={declared:DelayAim|null;skipped:boolean;program:number;card:number;current:number;clock:number;menu:number[];
  issued:ReuseTicket[];waiting:ReuseTicket[];expired:number[];aims:DelayAim[];
  pending:DelayAttack|null;result:DelayResult|null};
const windowOf=(s:Frame):Window=>s.pilot.delayWindow;
const same=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((x,i)=>x===b[i]);
const unique=(xs:number[])=>xs.length===new Set(xs).size;
const natural=(x:number)=>Number.isSafeInteger(x)&&x>=0;
const isReuse=(s:Frame)=>s.pilot.tag==="delayReuse";
const isClear=(s:Frame)=>s.pilot.tag==="delayClear";
const watched=(v?:string)=>!!(reuseFor(v)||clearFor(v));
const plays=(s:Frame,i:number,a:DelayProgram)=>s.people[i]?.general===a.versionKey&&s.people[i].life===0&&
  visible(s,s.people[i],i).includes(a.key);
const allowed=(s:Frame,i:number,a:DelayProgram)=>!s.book.some(x=>x.point==="@canUse")||
  !!decide(s.book,rulesView(s),"@canUse",i,null,{name:a.play[1],family:a.delayRule==="reuse"?"延时":"基本"},1,0,1);
const delayZone=(dst:number)=>dst>=5&&dst<43&&(dst-5)%4===0;

export function delayTag(e?:Effect){
  return e?.kind==="delayAction"?(e.stage==="place"?"delayReuse":e.stage==="clear"?"delayClear":""):"";
}
export function delayView(g:Game,first?:Effect):Window{
  const watch=g.players.some(p=>watched(p.general?.versionKey));
  const q=g.prompt,r:Window={declared:null,skipped:watch&&g.turn.skipped.includes("judge"),
    program:0,card:0,current:0,clock:watch?g.sequence:0,
    menu:[],issued:g.newDiscards??[],waiting:g.discardOffers??[],expired:g.expiredDiscards??[],
    aims:g.delayAims??[],pending:g.delayAttack??null,result:g.delayResult??null};
  if(g.delayDeclaration){
    const {seq,...v}=g.delayDeclaration,e=g.events.find(x=>x.seq===seq);
    const a=reuseFor(g.players[v.owner]?.general?.versionKey);
    if(!a||a.id!==v.program||e?.type!=="play"||e.actor!==v.owner||e.target!==v.target||
      e.as!==a.play[1]||e.card!==v.card||e.extra?.length)throw Error("Foreign delayed-trick declaration");
    r.declared=v;
  }
  for(const x of r.issued){
    const e=g.events.find(v=>v.seq===x.seq);
    if(!e||e.turn!==x.turn||(e.type==="take"?!(!e.obtain&&e.target===x.owner&&e.card===x.card):
      e.type!=="discard"||e.actor!==x.owner||e.card!==x.card))throw Error("Unverified discard event");
  }
  if(first?.kind!=="delayAction")return r;
  const a=delayById(first.program);
  if(q?.kind!=="pick"||!a||first.actor!==q.actor||a.versionKey!==g.players[q.actor]?.general?.versionKey||
      (a.delayRule==="reuse"?first.stage!=="place":first.stage!=="clear"))throw Error("Invalid delay prompt");
  r.program=a.id;
  for(const [i,o] of q.options.entries()){
    const e=o.steps[0],last=i+1===q.options.length;
    if(last&&first.stage==="clear"&&!o.steps.length&&o.card==null&&o.target==null)continue;
    if(o.steps.length!==1||e?.kind!=="delayAction"||e.program!==a.id||e.actor!==q.actor)
      throw Error("Foreign delay choice");
    if(first.stage==="place"&&"event" in e&&e.card===first.card&&e.event===first.event){
      r.card=first.card+1;r.current=first.event;
      if(last&&e.stage==="dismiss"&&o.target==null)continue;
      if(!last&&e.stage==="place"&&e.seq===g.sequence&&o.target===e.target){r.menu.push(e.target);continue;}
    }
    if(first.stage==="clear"&&!last&&e.stage==="clear"&&e.seq===g.sequence&&o.card===e.card){
      r.menu.push(e.card);continue;
    }
    throw Error("Invalid delayed trick option");
  }
  return r;
}

function placementSeats(s:Frame,a:Reuse,owner:number,id:number){
  if(!plays(s,owner,a)||!s.discard.includes(id)||!allowed(s,owner,a))return [];
  return s.people.flatMap((p,i)=>{
    const skills=visible(s,p,i);
    return p.life===0&&availableDelay(a,owner,i,p.delayKinds)&&!skills.includes("谦节")&&
      !(skills.includes("帷幕")&&frameSuit(s,owner,id)%2===0)?[i]:[];
  });
}
function delayCards(s:Frame,a:Clear){
  const owner=s.actor,t=s.people[s.owner];
  if(!t||t.life!==0||!plays(s,owner,a)||!judgeOpening(a,owner,s.owner,s.flags,s.phase,windowOf(s).skipped))return [];
  const {d,range}=rangeProfile(s,owner,s.owner,[]);
  if(d>range)return [];
  if(!s.book.some(r=>r.point==="@canDiscard"))return t.delays;
  const v=rulesView(s);
  return t.delays.filter(id=>!!decide(s.book,v,"@canDiscard",owner,s.owner,
    {name:catalog[id][0],family:["基本","锦囊","延时","装备"][catalog[id][1]]},1,0,1));
}
function validTicket(s:Frame,r:ReuseTicket){
  const a=reuseFor(s.people[r.owner]?.general),c=catalog[r.card];
  return !!a&&a.id===r.program&&r.turn===s.turn&&natural(r.seq)&&r.seq>0&&r.seq<=windowOf(s).clock&&
    !!c&&discardOrigin(a,r.owner,r.owner,c[1],c[2],s.discard.includes(r.card))&&
    s.flags.includes(issuedMark(a,r.seq))&&s.flags.includes(ticketMark(a,r.owner,r.card));
}
function shape(s:Frame){
  const w=windowOf(s);
  if(typeof w.skipped!=="boolean"||!Object.hasOwn(w,"declared")||!Object.hasOwn(w,"pending")||!Object.hasOwn(w,"result")||
    !natural(w.clock)||!s.people.some(p=>watched(p.general))&&(w.clock!==0||w.skipped)||
    !unique(w.waiting.map(r=>r.card))||!unique(w.waiting.map(r=>r.seq))||
    !w.waiting.every(r=>validTicket(s,r))||!s.flags.every(f=>!f.startsWith("reuse/")||w.waiting.some(r=>{
      const a=reuseFor(s.people[r.owner]?.general);return !!a&&ticketMark(a,r.owner,r.card)===f;
    })))return false;
  if(!isReuse(s)&&!isClear(s))return !w.menu.length&&!w.program&&!w.current&&!w.card;
  if(s.prompt!==2||s.count<2||s.count!==w.menu.length+1||!unique(w.menu))return false;
  const a=delayById(w.program);
  if(isClear(s))return a?.delayRule==="clear"&&w.current===0&&w.card===0&&same(w.menu,delayCards(s,a));
  return a?.delayRule==="reuse"&&w.card>0&&w.waiting.some(r=>r.program===a.id&&r.seq===w.current&&
    r.owner===s.actor&&r.card===w.card-1)&&same(w.menu,placementSeats(s,a,s.actor,w.card-1));
}
const equalTicket=(x:ReuseTicket,y:ReuseTicket)=>x.owner===y.owner&&x.program===y.program&&x.card===y.card&&
  x.turn===y.turn&&x.seq===y.seq&&x.move===y.move;
function sources(s:Frame,t:Frame){
  const p=windowOf(s),q=windowOf(t);
  if(q.clock<p.clock||!unique(q.expired))return false;
  let seq=p.clock;
  for(const r of q.issued){
    const m=t.transfers[r.move],a=reuseFor(s.people[r.owner]?.general),c=catalog[r.card];
    if(!a||a.id!==r.program||!c||!m||!natural(r.move)||m.id!==r.card||m.src!==hand(r.owner)||m.bottom||
      !discardOrigin(a,r.owner,(m.src-3)/4,c[1],c[2],m.dst===trash)||
      !natural(r.seq)||r.seq<=seq||r.seq>q.clock||r.turn<s.turn||r.turn>t.turn||
      r.turn===t.turn&&!t.flags.includes(issuedMark(a,r.seq)))return false;
    seq=r.seq;
  }
  const todo=[...p.waiting,...q.issued].filter(r=>{
    if(r.seq===p.current||r.turn!==t.turn)return false;
    return !t.transfers.some((m,i)=>m.src===trash&&m.id===r.card&&(r.seq<=p.clock||i>r.move));
  });
  if(!q.expired.every(n=>todo.some(r=>r.seq===n&&!placementSeats(t,reuseFor(t.people[r.owner].general)!,r.owner,r.card).length)))
    return false;
  const waiting=todo.filter(r=>!q.expired.includes(r.seq));
  return waiting.length===q.waiting.length&&waiting.every((r,i)=>equalTicket(r,q.waiting[i]));
}
export function conversionKind(s:Frame){
  const a=delayById(windowOf(s).program);
  if(a?.delayRule!=="reuse")throw Error("Unbound discard conversion");
  return delayKind(a);
}
export function reuseUse(s:Frame,c:Command,moves:Frame["transfers"]){
  const p=windowOf(s),id=p.card-1,target=p.menu[c.choice],a=moves[0],b=moves[1];
  return isReuse(s)&&shape(s)&&c.kind===0&&target!==undefined&&
    a?.id===id&&a.src===trash&&a.dst===hand(s.actor)&&!a.bottom&&
    b?.id===id&&b.src===a.dst&&b.dst===table&&!b.bottom&&
    moves.slice(2).every(m=>(m.src!==trash||m.dst===deck)&&
      (m.id!==id||m.src!==table||!delayZone(m.dst)||m.dst===delay(target)));
}
const equalAim=(r:DelayAim,x:DelayAim)=>r.owner===x.owner&&r.program===x.program&&r.card===x.card&&r.target===x.target;
export function placementMatches(s:Frame,t:Frame,c:Command){
  const p=windowOf(s),q=windowOf(t),moves=t.transfers;
  const used=reuseUse(s,c,moves);
  if(used!==(isReuse(s)&&c.kind===0&&c.choice<p.menu.length))return false;
  const added=used?[{program:p.program,owner:s.actor,card:p.card-1,target:p.menu[c.choice]}]:[];
  if(used?(!q.declared||!equalAim(q.declared,added[0])):q.declared!==null)return false;
  if(isReuse(s)&&!used&&moves.some(m=>m.src===trash&&m.dst!==deck))return false;
  const active=[...p.aims,...added];
  const next=active.filter(r=>t.resolving.includes(r.card)&&
    !moves.some(m=>m.id===r.card&&m.src===table&&m.dst!==table));
  return unique(active.map(r=>r.card))&&active.every(r=>reuseFor(s.people[r.owner]?.general)?.id===r.program&&
    moves.every(m=>m.id!==r.card||m.src!==table||!delayZone(m.dst)||m.dst===delay(r.target)))&&
    next.length===q.aims.length&&next.every((r,i)=>equalAim(r,q.aims[i]));
}

const equalAttack=(a:DelayAttack,b:DelayAttack)=>equalAim(a,b)&&a.seq===b.seq&&a.turn===b.turn&&
  a.depth===b.depth&&a.launched===b.launched&&a.hits===b.hits;
function attackMatches(s:Frame,t:Frame,c:Command){
  const p=windowOf(s),q=windowOf(t);
  let attack=p.pending;
  if(isClear(s)&&c.kind===0&&c.choice<p.menu.length){
    const a=clearFor(s.people[s.actor].general),m=t.transfers[0],card=p.menu[c.choice];
    if(attack||!a||!m||m.id!==card||m.src!==delay(s.owner)||m.dst!==trash||m.bottom||
      s.turn===t.turn&&!t.flags.includes(startMark(a,s.actor)))return false;
    const target=s.people[s.owner],launched=allowed(s,s.actor,a)&&
      !prohibits(visible(s,target,s.owner),"决斗","challenge",target.hand.length);
    attack={program:a.id,owner:s.actor,target:s.owner,card,seq:p.clock,turn:s.turn,depth:s.depth,hits:0,launched};
  }
  if(!attack)return !q.pending&&!q.result;
  const r=attack,a=clearFor(s.people[r.owner]?.general),note=q.result,hits=t.pilot.applied??[];
  if(!a||a.id!==r.program||r.turn!==s.turn||r.target!==s.owner||r.owner===r.target)return false;
  const limit=note?.limit??hits.length;
  if(!natural(limit)||limit>hits.length)return false;
  const qualifying=hits.filter(x=>x.source===r.owner&&x.turn===r.turn);
  const damage=r.launched?hits.slice(0,limit).filter(x=>x.source===r.owner&&x.turn===r.turn):[];
  if(qualifying.length!==damage.length)return false;
  const next={...r,hits:r.hits+damage.reduce((total,x)=>total+x.amount,0)};
  if(!note)return !!q.pending&&equalAttack(next,q.pending)&&t.turn===r.turn&&t.owner===r.target&&
    t.depth>r.depth&&t.flags.includes(startMark(a,r.owner))&&!t.flags.includes(finishMark(a,r.owner));
  if(q.pending||!equalAttack(next,note.attack)||!natural(note.start)||!natural(note.stop)||
    note.start>note.stop||note.stop>t.transfers.length||!p.pending&&note.start<1)return false;
  if(note.expired)return note.start===note.stop&&note.draw===0&&
    (t.result===0?!plays(t,r.owner,a):t.depth===0&&t.prompt===0&&note.stop===t.transfers.length&&
      note.limit===hits.length&&!t.flags.includes(finishMark(a,r.owner)));
  if(s.turn===t.turn&&!t.flags.includes(finishMark(a,r.owner)))return false;
  const moves=t.transfers.slice(note.start,note.stop),count=rewardMiss(a,next.hits);
  if(count===0)return !moves.length&&note.draw===0;
  const available=s.draw.length+s.discard.length+t.transfers.slice(0,note.start).reduce((n,m)=>
    n+Number(m.dst<=trash)-Number(m.src<=trash),0);
  return note.draw===Math.min(count,available)&&moves.filter(m=>m.src===deck).length===note.draw&&
    moves.every(m=>!m.bottom&&(m.src===deck&&m.dst===hand(r.owner)||m.src===trash&&m.dst===deck));
}

export function delayMatches(s:Frame,t:Frame,c:Command){
  if((isClear(s)||isReuse(s))&&(c.kind!==0||c.choice>=s.count))return false;
  return shape(s)&&shape(t)&&sources(s,t)&&placementMatches(s,t,c)&&attackMatches(s,t,c);
}
