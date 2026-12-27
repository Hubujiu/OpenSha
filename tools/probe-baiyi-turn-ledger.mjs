import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
const root=fileURLToPath(new URL("../",import.meta.url)),work=resolve(root,".nsh/verify");
const out=execFileSync(process.execPath,["--experimental-strip-types","tools/probe-baiyi-nonlord.mjs","--capture","--cross-anchor"],{cwd:root,encoding:"utf8",timeout:120000});
const summary=JSON.parse(out.split("\n").find(l=>l.startsWith("baiyi-summary ")).slice("baiyi-summary ".length));
const hash=x=>createHash("sha256").update(x).digest("hex");
const rotate=(r,a)=>{const i=r.indexOf(a);assert.notEqual(i,-1);return [...r.slice(i),...r.slice(0,i)];};
const rank=(r,f,i)=>rotate(r,f).indexOf(i);
function ledger(row){
 const path=resolve(work,"baiyi-"+row.seed+".trace.ndjson"),raw=readFileSync(path,"utf8"),trace=JSON.parse(raw);
 assert.equal(hash(raw),row.traceSHA);
 assert.equal(hash(readFileSync(resolve(work,"baiyi-"+row.seed+".save.json"))),row.saveSHA);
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
const ledgers=summary.results.map(ledger).filter(Boolean);
const seed8=ledgers.find(x=>x.seed===8);assert.ok(seed8);
assert.equal(seed8.traceSHA,"ffc478dfa4ef419a97cf1081083d25cc3b4822e5e8ea44967be6c1c18f416838");
assert.equal(seed8.saveSHA,"575f2525875fe221608755af45f2f84090cff46762ef16165bca9e4c7254a92f");
for(const l of ledgers)console.log("baiyi-ledger "+JSON.stringify(l));
console.log("baiyi-ledger-summary "+JSON.stringify({repeat:ledgers.filter(l=>l.targets.some(t=>t.repeatsOrdinary)).map(l=>l.seed),skipLive:ledgers.filter(l=>l.targets.some(t=>t.skipsOrdinaryAtLiveWrap)).map(l=>l.seed),games:ledgers.length}));
