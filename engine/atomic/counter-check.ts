import type {Command,Frame} from "../kernel.ts";
import type {Effect,Game} from "../model.ts";
import type {CounterTicket as Ticket,CounterTrace as Step} from "./counters.ts";
import type {CounterProgram as Program} from "../skill-dsl/counters.ts";
import {counterFor,counterById} from "../skill-dsl/counter-book.ts";
import {scoped,cardCode,decodeCard,compareHands,followFor,paidColour,reactionMenu} from "../skill-dsl/counters.ts";
import {frameSuit,visible} from "../intent.ts";
import {intervened} from "../impact.ts";
import {gear,hand,stored,trash} from "../movement.ts";

type Window={clock:number;rng:number;menu:number[];pending:readonly Ticket[];steps:readonly Step[]};
const same=(a:readonly number[],b:readonly number[])=>a.length===b.length&&a.every((n,i)=>n===b[i]);
const natural=(n:number)=>Number.isSafeInteger(n)&&n>=0;
const active=(s:Frame)=>s.people.some(p=>counterFor(p.general));
const privateStage=(q:Ticket)=>q.stage==="choose"||q.stage==="pay"||q.stage==="extra";
const live=(s:Frame,q:Ticket)=>s.people[q.source-1]?.life===0;
const eligible=(s:Frame,q:Ticket,a:Program)=>{
  const p=s.people[q.owner];
  return p?.life===0&&p.general===a.versionKey&&visible(s,p,q.owner).includes(a.key);
};
const sameTicket=(l:Ticket,r:Ticket)=>l.seq===r.seq&&l.owner===r.owner&&l.program===r.program&&
  l.amount===r.amount&&l.source===r.source&&l.index===r.index&&l.turn===r.turn&&l.stage===r.stage;

export function counterView(g:Game,first?:Effect):Window{
  const w:Window={clock:0,rng:0,menu:[],pending:g.counterPending??[],steps:g.counterSteps??[]};
  if(!g.players.some(p=>counterFor(p.general?.versionKey)))return w;
  w.clock=g.sequence;w.rng=g.rng;
  if(first?.kind==="damageResponse"){
    const q=g.prompt,r=w.pending[0];
    if(q?.kind!=="pick"||!r||q.actor!==r.owner||!privateStage(r))throw Error("Orphan damage response");
    for(const o of q.options){
      const e=o.steps[0];
      if(o.steps.length!==1||e.kind!=="damageResponse"||e.stage!==r.stage||e.seq!==r.seq)
        throw Error("Mixed damage response");
      if(r.stage!=="choose"){
        const {target,card}=decodeCard(e.value);
        if(o.target!==target||o.card!==(card??undefined))throw Error("Detached card option");
      }
      w.menu.push(e.value);
    }
  }
  const waiting=g.stack.flatMap(e=>e.kind==="damageResponse"?[{seq:e.seq,stage:e.stage as string}]:
    e.kind==="afterDamage"&&!e.reaction&&e.counterSeq!==undefined?[{seq:e.counterSeq,stage:"wait"}]:[]).reverse();
  const needed=w.pending.slice(w.menu.length?1:0);
  if(g.result===null&&(waiting.length!==needed.length||
    needed.some((q,i)=>q.seq!==waiting[i].seq||q.stage!==waiting[i].stage)))throw Error("Detached response stack");
  for(const r of w.steps){
    if(!r.stamp)continue;
    const event=g.events.findLast(e=>e.seq===r.stamp);
    if(r.op==="issue"){
      if(event?.type!=="damage"||!counterFor(g.players[event.actor]?.general?.versionKey))
        throw Error("Detached response injury");
      continue;
    }
    if(event?.type!=="skill"||event.origin?.sourceId!=="printed")throw Error("Missing response cue");
    const a=counterFor(g.players[event.actor]?.general?.versionKey);
    const branch=a&&(r.op==="discard"?a.discard[6]:r.op==="hit"?a.damage[3]:
      followFor(a,r.op==="bonus"?"discard":"damage")?.[3]);
    if(!a||event.name!==a.title||event.origin.versionKey!==a.versionKey||
      a.key!==a.versionKey+"/"+event.origin.skillId||event.origin.branchId!==branch)throw Error("Detached response cue");
  }
  return w;
}

function choices(s:Frame,q:Ticket,a:Program){
  const cards=s.people.flatMap((p,i)=>p.life!==0||!scoped(a,q.owner,q.source-1,i)?[]:[
    ...(q.owner===i?p.hand.map(id=>cardCode(i,id)):p.hand.length?[cardCode(i,null)]:[]),
    ...p.equipment.map(id=>cardCode(i,id))]);
  return q.stage==="choose"||q.stage==="wait"?reactionMenu(a,cards.length>0,live(s,q)):cards;
}
function shape(s:Frame){
  const w=s.counterWindow;
  if(!natural(w.clock)||!natural(w.rng)||w.rng>=4294967296)return false;
  if(!active(s))return w.clock===0&&w.rng===0&&!w.menu.length&&!w.pending.length&&!w.steps.length;
  if(s.result&&w.pending.length||w.pending.length>s.depth+1)return false;
  for(const [i,q] of w.pending.entries()){
    const a=counterFor(s.people[q.owner]?.general);
    if(!a||a.id!==q.program||![q.owner,q.source,q.amount,q.seq,q.turn,q.index].every(natural)||
      q.source>s.people.length||!q.amount||!q.seq||q.seq>w.clock||q.turn!==s.turn||
      i&&w.pending[i-1].seq<=q.seq)return false;
    if(privateStage(q)){
      if(i||!eligible(s,q,a)||!same(w.menu,choices(s,q,a))||!w.menu.length||s.prompt!==2||
        s.actor!==q.owner||s.count!==w.menu.length)return false;
    }else if(!["wait","afterPay","afterHit"].includes(q.stage)||!s.depth)return false;
  }
  return !!w.menu.length===(!!w.pending[0]&&privateStage(w.pending[0]));
}
function payment(s:Frame,t:Frame,r:Step){
  const {target,card}=decodeCard(r.value),p=s.people[target];
  if(!p)return false;
  const rng=card===null?(Math.imul(1664525,s.counterWindow.rng)+1013904223)>>>0:0;
  const id=card??p.hand[Math.floor(rng*p.hand.length/4294967296)];
  if(id===undefined||id+1!==r.card||r.roll!==rng)return false;
  const src=p.hand.includes(id)?hand(target):gear(target);
  const cargo=p.equipment[p.slots.indexOf("treasure")]===id?p.storage:[];
  return [...cargo,id].every((c,i)=>{
    const m=t.transfers[i];
    return m?.id===c&&m.src===(i<cargo.length?stored(target):src)&&m.dst===trash&&!m.bottom;
  });
}
function held(s:Frame,t:Frame,seat:number,pos:number){
  const zone=hand(seat);
  return t.transfers.slice(0,pos).reduce((n,m)=>n+Number(m.dst===zone)-Number(m.src===zone),s.people[seat].hand.length);
}
function directed(t:Frame,q:Ticket,a:Program){
  const h=t.pilot.applied?.[0],target=q.source-1;
  return !!q.source&&(h?.source===q.owner&&h.target===target&&h.amount===a.damage[1]||
    intervened(t,q.owner,target,a.damage[1]));
}
function validFields(r:Step){
  return [r.seq,r.value,r.card,r.stamp,r.pos,r.roll].every(natural)&&
    (r.op==="discard"||(!r.card&&!r.roll))&&
    (r.op==="discard"||r.value===(r.op==="hit"?2:r.op==="pay"?1:0))&&
    !!r.stamp===["issue","hit","bonus","discard","extra","exhausted"].includes(r.op);
}
export function counterMatches(s:Frame,t:Frame,c:Command){
  if(!shape(s)||!shape(t))return false;
  const p=s.counterWindow,w=t.counterWindow;
  if(w.clock<p.clock)return false;
  if(!active(t))return !p.pending.length;
  const hits=(t.pilot.applied??[]).filter(h=>counterFor(t.people[h.target]?.general));
  let stack=[...p.pending],index=0,stamp=p.clock,pos=0;
  if(p.menu.length&&(!w.steps.length||c.kind!==0||c.actor!==s.actor||p.menu[c.choice]!==w.steps[0].value))
    return false;
  for(const [i,r] of w.steps.entries()){
    if(!validFields(r)||r.pos<pos||r.pos>t.transfers.length||r.stamp&&(r.stamp<=stamp||r.stamp>w.clock))return false;
    pos=r.pos;if(r.stamp)stamp=r.stamp;
    if(r.op==="issue"){
      const h=hits[index++],a=h&&counterFor(t.people[h.target]?.general);
      if(!a||r.stamp!==r.seq||!i&&p.menu.length)return false;
      stack.unshift({program:a.id,owner:h.target,source:h.source===null?0:h.source+1,amount:h.amount,
        turn:h.turn,index:h.index,seq:r.seq,stage:"wait"});
      continue;
    }
    const q=stack.shift(),a=q&&counterById(q.program);
    if(!q||!a||q.seq!==r.seq)return false;
    const keep=(stage:Ticket["stage"])=>stack.unshift({...q,stage});
    if(privateStage(q)){
      if(i||!p.menu.length||r.pos||r.stamp&&r.stamp!==p.clock+1)return false;
      if(q.stage==="choose"){
        if(r.op==="pay"){
          if(w.steps.length!==1||w.rng!==p.rng||w.clock!==p.clock||t.transfers.length||t.turn!==s.turn||
            t.depth!==s.depth||t.result||t.pilot.applied?.length||t.people.some(x=>x.changes.length||x.edits.length))return false;
          keep("pay");
        }
        else if(r.op==="hit"){
          if(!directed(t,q,a))return false;
          if(followFor(a,"damage"))keep("afterHit");
        }else if(r.op!=="pass")return false;
      }else{
        if(r.op!=="discard"||!payment(s,t,r))return false;
        if(q.stage==="pay"&&q.source&&paidColour(a,frameSuit(s,decodeCard(r.value).target,r.card-1)%2===0))
          keep("afterPay");
      }
      continue;
    }
    if(r.op==="expire"){
      if(eligible(t,q,a))return false;
      continue;
    }
    if(q.stage==="wait"){
      if(r.op==="open")keep("choose");
      else if(r.op!=="empty"||choices(t,q,a).length)return false;
    }else if(q.stage==="afterPay"){
      if(r.op==="bonus"){
        if(!directed(t,q,a))return false;
      }else if(r.op!=="stop"||live(t,q))return false;
    }else{
      const more=live(t,q)&&compareHands(a,held(s,t,q.owner,pos),held(s,t,q.source-1,pos));
      if(more){
        if(r.op==="extra")keep("extra");
        else if(r.op!=="exhausted"||choices(t,q,a).length)return false;
      }else if(r.op!=="stop")return false;
    }
  }
  return index===hits.length&&(t.result!==0||
    stack.length===w.pending.length&&stack.every((q,i)=>sameTicket(q,w.pending[i])));
}
