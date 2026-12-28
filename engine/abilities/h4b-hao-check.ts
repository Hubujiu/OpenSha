import type {Command,Frame} from "../kernel.ts";
import {recordFor,scheduleOp} from "../skill-dsl/record-book.ts";
const plan=recordFor("closing")!,limit=scheduleOp(plan)![3][3];
const expectedDelta=(owner:number,target:number)=>target>owner?owner-target:Math.max(0,Math.min(limit,owner)-target);
import {deck,trash,hand} from "../movement.ts";
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const choose=(f:Frame)=>f.pilot.tag==="haoChoose";
const pay=(f:Frame)=>f.pilot.tag==="haoPay";
const targets=(f:Frame,h:number)=>f.people.flatMap((p,i)=>i!==h&&p.life===0?[i]:[]);
function validWindow(f:Frame,h:number){
  if(choose(f))return h>=0&&f.owner===h&&f.actor===h&&f.prompt===2&&f.phase===5&&
    f.people[h].life===0&&f.count===targets(f,h).length+1&&f.pilot.haoCost===0&&!f.pilot.haoPicked.length;
  if(!pay(f))return f.pilot.haoCost===0&&!f.pilot.haoPicked.length;
  const xs=f.pilot.haoPicked,p=f.people[f.actor];
  return h>=0&&f.prompt===2&&f.phase===5&&p.life===0&&f.pilot.haoCost<=p.hand.length&&f.pilot.haoCost>xs.length&&
    new Set(xs).size===xs.length&&xs.every(id=>p.hand.includes(id))&&f.count===p.hand.length-xs.length;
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
function countAt(s:Frame,t:Frame,i:number,at:number){
  const zone=hand(i);
  return s.people[i].hand.length+t.transfers.slice(0,at).reduce((n,m)=>n+Number(m.dst===zone)-Number(m.src===zone),0);
}
export function haoMatches(s:Frame,t:Frame,c:Command){
  const h=t.people.findIndex(p=>p.general===plan.versionKey),b=s.people.findIndex(p=>p.general===plan.versionKey);
  if(!validWindow(s,b)||!validWindow(t,h))return false;
  if(h<0)return !s.pilot.haoOrders.length&&!t.pilot.haoOrders.length&&!t.pilot.haoReceipts.length;
  let orders=s.pilot.haoOrders.slice();
  if(choose(s)){
    if(c.kind!==0)return false;
    const target=targets(s,h)[c.choice];
    if(target!==undefined){
      if(orders.some(o=>o.turn===s.turn))return false;
      orders.push({target,turn:s.turn,ownDone:false});
    }
  }
  let pending:number|undefined;
  if(pay(s)){
    if(c.kind!==0)return false;
    const card=s.people[s.actor].hand.filter(id=>!s.pilot.haoPicked.includes(id))[c.choice];
    if(card===undefined)return false;
    const ids=[...s.pilot.haoPicked,card];
    if(ids.length<s.pilot.haoCost){
      return t.turn===s.turn&&pay(t)&&t.actor===s.actor&&t.pilot.haoCost===s.pilot.haoCost&&
        same(t.pilot.haoPicked,ids)&&same(orders,t.pilot.haoOrders)&&!t.pilot.haoReceipts.length&&!t.transfers.length;
    }
    const paid=t.transfers.filter(m=>m.src===hand(s.actor)&&m.dst===trash).slice(0,ids.length).map(m=>m.id);
    if(!same(paid,ids))return false;
  }
  const bs=boundaries(s,t);
  let stop=0,turn=0;
  for(const r of t.pilot.haoReceipts){
    const order=orders.find(o=>o.turn===r.orderTurn&&o.target===r.target);
    if(!order||r.start<stop||r.stop<r.start||r.stop>t.transfers.length||r.turn<turn||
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
  if(pay(t)!==(pending!==undefined)||pending!==undefined&&(t.pilot.haoCost!==pending||t.pilot.haoPicked.length!==0))return false;
  if(!same(orders,t.pilot.haoOrders))return false;
  // Any turn that already closed must have consumed its due order, even
  // if the target's entire turn was skipped. A terminal state discards
  // continuations and cannot demand resolution of an unfinished turn.
  if(!t.result&&orders.some(o=>bs.some(x=>x.turn<t.turn&&
    (!o.ownDone?x.turn===o.turn&&x.seat===h:x.turn>o.turn&&x.seat===o.target))))return false;
  return true;
}
