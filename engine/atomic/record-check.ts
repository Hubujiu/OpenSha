import {recordPass} from "../skill-dsl/event-editions.ts";
import {recordFor,scheduleOp,shieldAmount} from "../skill-dsl/record-book.ts";
import type {Program} from "../skill-dsl/record-book.ts";
import type {Frame,Command} from "../kernel.ts";
import {catalog} from "../generated.ts";
import {rulesView,visible} from "../intent.ts";
import {decide} from "../ruleset/permissions.ts";
import {deck,hand,gear,delay,table,trash} from "../movement.ts";
import {recordView} from "./record-wire.ts";
import type {Acquisition,DamageRecord} from "./records.ts";

type Ledger=ReturnType<typeof recordView>;
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const unique=(xs:readonly number[])=>new Set(xs).size===xs.length;
const pool=(s:Frame,t:number)=>[...s.people[t].hand,...s.people[t].equipment];
const present=(s:Frame,a:Program)=>s.revision!==0&&s.people.some(p=>p.general===a.versionKey);
const emptyDamage=(j:Ledger)=>!j.damage.length&&!j.closed.length&&!j.acquisition.length&&!j.open.length&&
  !j.equipment.length&&!j.fromDamage&&j.hit===0&&j.rng===0&&!j.damageTargets.length;
const emptyLoss=(j:Ledger)=>!j.losses.length&&!j.lossTargets.length&&!j.grant.length&&!j.asked&&!j.done&&!j.fromLoss;
const emptyOrder=(j:Ledger)=>!j.orders.length&&!j.settled.length&&!j.picked.length&&!j.cost&&!j.scheduling&&!j.paying;
export function emptyRecords(s:Frame){
  const j=recordView(s);
  return emptyDamage(j)&&emptyLoss(j)&&emptyOrder(j);
}

// Reconstruct the ordered seats from the projected board, independently
// of the host menu and of any flag set by the reply.
export function recordTargets(s:Frame,a:Program,owner:number,source:number){
  return s.people.flatMap((p,i)=>p.life===0&&i!==owner&&(a.record[2]!=="nonParticipants"||i+1!==source)&&
    (a.record[3]!=="obtainable"||pool(s,i).length>0)?[i+1]:[]);
}
function menu(s:Frame,a:Program,owner:number,source:number,wire?:number[]){
  const p=s.people[owner];
  if(s.result!==0||s.actor!==owner||s.prompt!==2||p?.general!==a.versionKey||p.life!==0||
     !visible(s,p,owner).includes(a.key)||a.record[1]!=="actualDamage"&&(s.owner!==owner||s.phase!==5)||
     a.record[3]==="obtainable"&&s.book.some(r=>r.point==="@canGain"))return false;
  const seats=recordTargets(s,a,owner,source);
  const entries=recordPass(a.id,s.ruleEdition??0)===null?seats:[...seats,0];
  return seats.length>0&&s.count===entries.length&&(!wire||same(wire,entries));
}
function damageMenu(s:Frame,a:Program,x:Ledger){
  if(!present(s,a))return emptyDamage(x);
  if(x.open.some((id,i)=>id<=(x.open[i-1]??0)||x.closed.includes(id)||!x.damage.some(h=>h.seq===id)))return false;
  if(!x.fromDamage)return x.hit===0&&x.rng===0&&!x.damageTargets.length;
  const h=x.damage.find(h=>h.seq===x.hit);
  return !!h&&x.open.includes(h.seq)&&Number.isSafeInteger(x.rng)&&x.rng>=0&&x.rng<4294967296&&
    menu(s,a,h.actor,h.source,x.damageTargets);
}
function equipment(t:Frame,a:Program,p:Ledger,q:Ledger){
  const entries=[...p.equipment,...q.acquisition.filter(r=>r.equip).map(r=>({seq:r.seq,actor:r.actor,card:r.card-1}))];
  if(!unique(entries.map(x=>x.card))||entries.some(x=>!catalog[x.card]?.[4]||t.people[x.actor]?.general!==a.versionKey))return false;
  const left=[];
  for(const x of entries){
    const exit=t.transfers.find(m=>m.id===x.card&&m.src===table);
    if(exit){
      if(exit.dst!==gear(x.actor)&&!(exit.dst===trash&&(t.people[x.actor].life===2||t.result!==0)))return false;
    }else{
      if(!t.resolving.includes(x.card))return false;
      left.push(x);
    }
  }
  return (t.result===0||!left.length)&&same(q.equipment,left);
}
// Identity frames have no training-only locked hands or disabled slots.
// Evaluate policies on the board *after* obtaining the physical card.
function immediateUse(s:Frame,actor:number,donor:number,card:number){
  const [name,,,,slot]=catalog[card];
  if(!slot)return false;
  if(!s.book.length)return true;
  const view=rulesView(s),source=view.people[donor];
  if(s.people[donor].hand.includes(card))source.hand--;
  else source.equipment=source.equipment.filter(x=>x!==name);
  view.people[actor].hand++;
  const pass=(point:"@canReplace"|"@canPay"|"@canUse")=>
    decide(s.book,view,point,actor,null,{name,family:"装备"},1,0,1)===1;
  return (!s.people[actor].equipment.some(id=>catalog[id][4]===slot)||pass("@canReplace"))&&pass("@canPay")&&pass("@canUse");
}
function acquire(s:Frame,t:Frame,h:DamageRecord,target:number,r:Acquisition,rngBefore:number){
  const donor=target-1,cards=pool(s,donor),rng=(Math.imul(1664525,rngBefore)+1013904223)>>>0;
  const card=cards[Math.floor(rng/4294967296*cards.length)];
  if(card===undefined||r.card!==card+1||r.rngBefore!==rngBefore||r.rngAfter!==rng)return false;
  const src=s.people[donor].hand.includes(card)?hand(donor):gear(donor);
  const moves=t.transfers.filter(m=>m.id===card);
  if(moves[0]?.src!==src||moves[0].dst!==hand(h.actor)||moves[0].bottom)return false;
  const expected=immediateUse(s,h.actor,donor,card);
  return r.equip===expected&&expected===moves.slice(1).some(m=>m.src===hand(h.actor)&&m.dst===table)&&
    (!expected||moves[1]?.src===hand(h.actor)&&moves[1].dst===table&&!moves[1].bottom);
}
function damage(s:Frame,t:Frame,c:Command,a:Program,p:Ledger,q:Ledger){
  if(!damageMenu(s,a,p)||!damageMenu(t,a,q)||!equipment(t,a,p,q)||
     !same(q.damage.slice(0,p.damage.length),p.damage)||!unique(q.damage.map(h=>h.seq)))return false;
  const added=q.damage.slice(p.damage.length);
  if(added.some((h,i)=>h.seq<=(i?added[i-1].seq:p.damage.at(-1)?.seq??0)||h.revision!==t.revision||
    !Number.isSafeInteger(h.source)||h.source<0||h.source>t.people.length||t.people[h.actor]?.general!==a.versionKey||
    h.amount<=0||t.people[h.actor].changes[h.index]?.kind!==0||t.people[h.actor].changes[h.index]?.amount!==h.amount))return false;
  if(q.open.some(id=>!p.open.includes(id)&&!added.some(h=>h.seq===id)))return false;
  const expected=t.people.flatMap((b,i)=>b.general===a.versionKey?b.changes.flatMap((d,j)=>d.kind===0?[i+"/"+j]:[]):[]);
  if(!same(added.map(h=>h.actor+"/"+h.index).sort(),expected.sort()))return false;
  if(!p.fromDamage)return same(q.closed,p.closed)&&q.acquisition.length===0;
  const h=p.damage.find(h=>h.seq===p.hit),target=p.damageTargets[c.choice],r=q.acquisition[0];
  if(!h||target===undefined||!r||c.kind!==0||q.acquisition.length!==1||r.seq!==h.seq||r.actor!==h.actor||
    r.target!==target||!same(q.closed,[...p.closed,h.seq]))return false;
  if(target===0)return r.card===0&&r.rngBefore===0&&r.rngAfter===0&&!r.equip;
  return acquire(s,t,h,target,r,p.rng);
}

function boundaries(s:Frame,t:Frame){
  const alive=s.people.map(p=>p.life!==2),out=[{turn:s.turn,seat:s.owner}];
  let turn=s.turn;
  for(const tick of t.ticks){
    if(tick.kind===4)alive[tick.value]=false;
    else if(tick.kind===0||tick.kind===1&&alive[tick.value])out.push({turn:++turn,seat:tick.value});
  }
  return out;
}
function losses(s:Frame,t:Frame,a:Program,p:Ledger,q:Ledger){
  const prior=p.losses,added=q.losses.slice(prior.length);
  if(!same(prior,q.losses.slice(0,prior.length))||!unique(added.map(x=>x.index)))return false;
  if(!added.length)return true;
  const clock=boundaries(s,t);
  return added.every((r,i)=>{
    const m=t.transfers[r.index];
    return r.seq>(i?added[i-1].seq:prior.at(-1)?.seq??0)&&r.revision===t.revision&&r.turn>=s.turn&&r.turn<=t.turn&&
      clock.some(x=>x.turn===r.turn&&x.seat===r.owner)&&t.people[r.owner]?.general===a.versionKey&&
      Number.isSafeInteger(r.actor)&&r.actor>=0&&r.actor<t.people.length&&(r.kind==="discard"&&r.actor===r.owner||r.kind==="take")&&
      m?.id===r.card&&m.dst===trash&&[hand(r.owner),gear(r.owner),delay(r.owner)].includes(m.src);
  });
}
function lossMenu(s:Frame,a:Program,p:Ledger){
  if(!present(s,a))return emptyLoss(p);
  if(!p.fromLoss)return !p.lossTargets.length;
  return p.asked===s.turn&&p.done!==s.turn&&p.losses.some(x=>x.owner===s.owner&&x.turn===s.turn)&&
    menu(s,a,s.owner,0,p.lossTargets);
}
function granted(s:Frame,t:Frame,c:Command,a:Program,p:Ledger,q:Ledger){
  if(!lossMenu(s,a,p)||!lossMenu(t,a,q))return false;
  if(p.fromLoss){
    const target=p.lossTargets[c.choice];
    if(c.kind!==0||target===undefined||q.done!==s.turn||!same(q.grant,[{owner:s.owner,turn:s.turn,target}]))return false;
  }else if(q.done!==p.done||q.grant.length)return false;
  if(q.fromLoss)return q.asked===t.turn&&p.asked!==t.turn&&(!p.fromLoss||t.turn>s.turn);
  return q.asked===p.asked;
}
export function shieldCredit(s:Frame,t:Frame,c:Command,seat:number){
  const p=recordView(s),a=recordFor("discardLoss");
  return a&&p.fromLoss&&p.lossTargets[c.choice]===seat+1&&granted(s,t,c,a,p,recordView(t))?shieldAmount(a)??0:0;
}

function orderWindow(f:Frame,a:Program,h:number,j:Ledger){
  if(!present(f,a))return emptyOrder(j);
  if(j.scheduling)return menu(f,a,h,0)&&j.cost===0&&!j.picked.length&&!j.orders.some(o=>o.turn===f.turn);
  if(!j.paying)return j.cost===0&&!j.picked.length;
  const xs=j.picked,p=f.people[f.actor];
  return h>=0&&f.prompt===2&&f.phase===5&&p.life===0&&j.cost<=p.hand.length&&j.cost>xs.length&&
    unique(xs)&&xs.every(id=>p.hand.includes(id))&&f.count===p.hand.length-xs.length;
}
function countAt(s:Frame,t:Frame,i:number,at:number){
  const zone=hand(i);
  return s.people[i].hand.length+t.transfers.slice(0,at).reduce((n,m)=>n+Number(m.dst===zone)-Number(m.src===zone),0);
}
function ordersMatch(s:Frame,t:Frame,c:Command,plan:Program,p:Ledger,q:Ledger){
  const op=scheduleOp(plan);
  if(!op)return false;
  const expectedDelta=(owner:number,target:number)=>target>owner?owner-target:Math.max(0,Math.min(op[3][3],owner)-target);
  const h=t.people.findIndex(p=>p.general===plan.versionKey),b=s.people.findIndex(p=>p.general===plan.versionKey);
  if(!orderWindow(s,plan,b,p)||!orderWindow(t,plan,h,q))return false;
  if(h<0)return !p.orders.length&&!q.orders.length&&!q.settled.length;
  let orders=p.orders.slice();
  if(p.scheduling){
    if(c.kind!==0||c.choice>=s.count)return false;
    const target=recordTargets(s,plan,h,0).map(i=>i-1)[c.choice];
    if(target!==undefined){
      if(orders.some(o=>o.turn===s.turn))return false;
      orders.push({target,turn:s.turn,ownDone:false});
    }
  }
  let pending:number|undefined;
  if(p.paying){
    if(c.kind!==0||c.choice>=s.count)return false;
    const card=s.people[s.actor].hand.filter(id=>!p.picked.includes(id))[c.choice];
    if(card===undefined)return false;
    const ids=[...p.picked,card];
    if(ids.length<p.cost){
      return t.turn===s.turn&&q.paying&&t.actor===s.actor&&q.cost===p.cost&&
        same(q.picked,ids)&&same(orders,q.orders)&&!q.settled.length&&!t.transfers.length;
    }
    const paid=t.transfers.filter(m=>m.src===hand(s.actor)&&m.dst===trash).slice(0,ids.length).map(m=>m.id);
    if(!same(paid,ids))return false;
  }
  const bs=boundaries(s,t);
  let stop=0,turn=0;
  for(const r of q.settled){
    const order=orders.find(o=>o.turn===r.orderTurn&&o.target===r.target);
    if(r.target<0||r.target>=t.people.length||!order||r.start<stop||r.stop<r.start||r.stop>t.transfers.length||r.turn<turn||
      !bs.some(x=>x.turn===r.turn&&x.seat===r.closing)||r.turn===t.turn&&t.phase!==5)return false;
    const self=!order.ownDone&&r.closing===h&&r.turn===order.turn;
    const other=order.ownDone&&r.closing===order.target&&r.turn>order.turn;
    const dead=[s.people[h],t.people[h],s.people[r.target],t.people[r.target]].some(p=>p?.life===2);
    if(r.expired?!dead:!self&&!other)return false;
    const d=r.expired?0:expectedDelta(countAt(s,t,h,r.start),countAt(s,t,r.target,r.start));
    if(d!==r.delta)return false;
    const slice=t.transfers.slice(r.start,r.stop);
    const stock=s.draw.length+s.discard.length+t.transfers.slice(0,r.start).reduce((n,m)=>
      n+Number(m.dst===deck||m.dst===trash)-Number(m.src===deck||m.src===trash),0);
    if(d>0){
      if(slice.some(m=>!(m.src===deck&&m.dst===hand(r.target)||m.src===trash&&m.dst===deck))||
        slice.filter(m=>m.dst===hand(r.target)).length!==Math.min(d,stock))return false;
    }else if(slice.length)return false;
    if(d<0){
      if(pending!==undefined)return false;
      pending=-d;
      if(t.actor!==r.target)return false;
    }
    orders=orders.flatMap(o=>o!==order?[o]:r.expired||other?[]:[{...o,ownDone:true}]);
    stop=r.stop;turn=r.turn;
  }
  if(q.paying!==(pending!==undefined)||pending!==undefined&&(q.cost!==pending||q.picked.length!==0))return false;
  if(!same(orders,q.orders))return false;
  // Any turn that already closed must have consumed its due order, even
  // if the target's entire turn was skipped. A terminal state discards
  // continuations and cannot demand resolution of an unfinished turn.
  if(!t.result&&orders.some(o=>bs.some(x=>x.turn<t.turn&&
    (!o.ownDone?x.turn===o.turn&&x.seat===h:x.turn>o.turn&&x.seat===o.target))))return false;
  return true;
}

// The compiler permits one subscription per evidence channel. A missing
// subscription can only have an entirely empty legacy projection.
export function recordMatches(s:Frame,t:Frame,c:Command){
  const p=recordView(s),q=recordView(t),hit=recordFor("actualDamage"),loss=recordFor("discardLoss"),close=recordFor("closing");
  return (hit?damage(s,t,c,hit,p,q):emptyDamage(p)&&emptyDamage(q))&&
    (loss?losses(s,t,loss,p,q)&&granted(s,t,c,loss,p,q):emptyLoss(p)&&emptyLoss(q))&&
    (close?ordersMatch(s,t,c,close,p,q):emptyOrder(p)&&emptyOrder(q));
}
