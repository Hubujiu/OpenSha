import assert from "node:assert/strict";
const rotate=(r,a)=>{const i=r.indexOf(a);assert.notEqual(i,-1);return [...r.slice(i),...r.slice(0,i)];};
const rank=(r,f,i)=>rotate(r,f).indexOf(i);
export function baiyiTurnLedger(trace,row){
 let s=trace.initial,ring=s.seatRing.slice(),alive=s.people.map(p=>p.life!==2);
 let round=s.round,anchor=s.anchor,turn=s.turn,owner=s.owner,extra=s.extra;
 const events=[];
 for(const {next:t} of trace.moves){
  for(const tick of t.ticks){
   const {kind,value}=tick;
   const base={revision:s.revision,kind,value,round,anchor,turn,owner,extra,alive:alive.slice(),ring:ring.slice()};
   if(kind===0){
    const expected=turn===0?s.first:rotate(ring,anchor).slice(1).concat(anchor).find(i=>alive[i]);
    assert.equal(value,expected,"ordinary next actual live participant");
    round=turn===0?1:round+Number(rank(ring,s.first,value)<=rank(ring,s.first,anchor));
    anchor=value;owner=value;turn++;extra=false;
   }else if(kind===1&&alive[value]){
    owner=value;turn++;extra=true;
   }else if(kind===4){assert.ok(alive[value]);alive[value]=false;}
   else if(kind===5){
    const a=Math.floor(value/16),b=value%16;assert.ok(alive[a]&&alive[b]);
    ring=ring.map(i=>i===a?b:i===b?a:i);
   }
   if(kind!==2)events.push({...base,afterRound:round,afterAnchor:anchor,afterOwner:owner,afterTurn:turn,afterExtra:extra,afterAlive:alive.slice(),afterRing:ring.slice()});
  }
  assert.equal(t.round,round);assert.equal(t.anchor,anchor);assert.equal(t.turn,turn);assert.equal(t.owner,owner);assert.equal(t.extra,extra);
  assert.deepEqual(t.seatRing,ring);assert.deepEqual(t.people.map(p=>p.life!==2),alive);
  s=t;
 }
 const i=events.findIndex(e=>e.kind===5);if(i<0)return null;
 const swap=events[i],x=Math.floor(swap.value/16),y=swap.value%16;
 const from=events.slice(0,i),after=events.slice(i+1),same=events.filter(e=>e.kind===0&&e.afterRound===swap.round);
 const wrap=after.find(e=>e.kind===0&&e.afterRound>swap.round);
 function target(seat){
  const before=from.filter(e=>e.kind===0&&e.value===seat&&e.afterRound===swap.round).map(e=>e.revision);
  const later=after.filter(e=>e.kind===0&&e.value===seat&&e.afterRound===swap.round).map(e=>e.revision);
  const death=after.find(e=>e.kind===4&&e.value===seat);
  const extraStarts=events.filter(e=>e.kind===1&&e.value===seat&&e.alive[seat]&&e.round===swap.round).map(e=>e.revision);
  return {seat,oldRank:rank(swap.ring,trace.initial.first,seat),newRank:rank(swap.afterRing,trace.initial.first,seat),before,later,extraStarts,death:death?.revision??null,aliveAtWrap:wrap?.alive[seat]??null,
   repeatsOrdinary:before.length>0&&later.length>0,
   skipsOrdinaryAtLiveWrap:!before.length&&!later.length&&wrap?.alive[seat]===true};
 }
 return {seed:row.seed,steps:row.steps,traceSHA:row.traceSHA,saveSHA:row.saveSHA,first:trace.initial.first,swap,wrap:wrap??null,targets:[target(x),target(y)],roundOrdinary:same.map(e=>[e.revision,e.value]),turnEvents:events};
}
