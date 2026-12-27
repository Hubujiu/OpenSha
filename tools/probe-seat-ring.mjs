import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {newMatch,submit,restore,encode,perspective,chooseBotAction,checkState,distance,seatOrder,trySubmit} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {identity} from "../standard/identity.ts";
import {seatRingTrial} from "../standard/seat-ring-pilot.ts";
import {swapRing,staticSeatRingId} from "../engine/seat-ring.ts";
const mode=seatRingTrial(),old=identity(5),ring=mode.seatRing;
const hash=x=>createHash("sha256").update(x).digest("hex");
const rotate=(a,start)=>{const i=a.indexOf(start);return [...a.slice(i),...a.slice(0,i)]};
const next=(alive,anchor)=>rotate(ring,anchor).slice(1).concat(anchor).find(i=>alive[i]);
const rank=(s,first)=>rotate(ring,first).indexOf(s);
const started=Date.now(),results=[];
assert.deepEqual(swapRing([0,1,2,3,4],1,2),[0,2,1,3,4]);
assert.throws(()=>swapRing([0,1,1,3,4],1,2));
assert.throws(()=>swapRing([0,1,2,3,4],1,1));
for(const bad of [[0,1,1,3,4],[0,1,2,3,4],[0,2,1,4,6],[],[0,2,1,4,3.5]])assert.throws(()=>newMatch({...mode,seatRing:bad},0));
assert.throws(()=>newMatch({...old,seatRing:ring},0));assert.throws(()=>newMatch({...mode,id:old.id},0));
for(let seed=0;seed<8;seed++){
 let m=newMatch(mode,seed),initial=m.state,base=newMatch(old,seed).state;
 assert.equal(initial.scenario.id,staticSeatRingId);
 assert.deepEqual(initial.players.map(p=>[p.seat,p.role]),base.players.map(p=>[p.seat,p.role]));
 assert.deepEqual(initial.draft.pool,base.draft.pool);
 assert.equal(initial.first,base.first);
 assert.equal(distance(initial,0,2),1);assert.equal(distance(base,0,2),2);
 assert.equal(distance(initial,1,2),1);assert.equal(distance(initial,1,3),2);
 assert.deepEqual(seatOrder(initial,initial.first),rotate(ring,initial.first));
 const identities=initial.players.map(p=>[p.seat,p.role]),trace={initial:project(initial),moves:[]},draft=[],normals=[];
 let deathSkips=0,restores=0,stale=0,negative=0,deadSeen=false;
 while(m.state.prompt&&trace.moves.length<900){
  const g=m.state,q=g.prompt,a=chooseBotAction(perspective(g,q.actor)),before=project(g);
  if(q.kind==="draft")draft.push(q.actor);
  m=submit(m,a);checkState(m.state);const n=m.state,after=project(n);
  assert.deepEqual(n.players.map(p=>[p.seat,p.role]),identities);
  assert.deepEqual(n.seatRing,ring);
  const alive=g.players.map(p=>p.life!=="dead");let turn=g.turn.number,anchor=g.turn.anchor,round=g.turn.round;
  for(const tick of n.ticks){
   if(tick.kind===4){alive[tick.value]=false;deadSeen=true;}
   if(tick.kind!==0&&tick.kind!==1)continue;
   if(tick.kind===1){if(alive[tick.value])turn++;continue;}
   const expected=turn?next(alive,anchor):g.first;assert.equal(tick.value,expected);
   const right=rotate(ring,anchor)[1];
   if(turn&&!alive[right])deathSkips++;
   round=turn?round+Number(rank(tick.value,g.first)<=rank(anchor,g.first)):1;
   normals.push({revision:g.revision,seat:tick.value,round,anchor});anchor=tick.value;turn++;
  }
  assert.equal(n.turn.anchor,anchor);assert.equal(n.turn.round,round);
  if(trace.moves.length===0){
   assert.throws(()=>certify(before,{...after,seatRing:[0,1,2,3,4]},command(a)));negative++;
   assert.throws(()=>certify(before,{...after,seatRing:[0,2,1,4,4]},command(a)));negative++;
  }
  if(trace.moves.length===25||trace.moves.length===75||trace.moves.length===150){
   const save=encode(m),cold=restore(mode,save);assert.deepEqual(project(cold.state),after);m=cold;restores++;
   assert.equal(trySubmit(m,a).accepted,false);stale++;
   assert.throws(()=>restore(old,save));
  }
  trace.moves.push({action:command(a),next:after});
 }
 assert.ok(m.state.result,"no terminal actual game within bound");
 assert.deepEqual(draft,rotate(ring,initial.first));
 const save=encode(m);assert.equal(encode(restore(mode,save)),save);
 if(process.argv.includes("--capture")){
  const root=fileURLToPath(new URL("../",import.meta.url)),work=resolve(root,".nsh/verify");
  mkdirSync(work,{recursive:true});
  writeFileSync(resolve(work,"seat-ring-"+seed+".trace.ndjson"),JSON.stringify(trace)+"\n");
  writeFileSync(resolve(work,"seat-ring-"+seed+".save.json"),save);
 }
 const result={seed,winner:m.state.result,steps:trace.moves.length,round:m.state.turn.round,draft,normals,deathSkips,deadSeen,restores,stale,negative,traceSHA:hash(JSON.stringify(trace)+"\n"),saveSHA:hash(save)};
 console.log("seat-ring-trial "+JSON.stringify(result));results.push(result);
 if(result.round>=2&&deathSkips>0)break;
}
assert.ok(results.some(r=>r.round>=2&&r.deathSkips>0),"need actual death-skipping and round rollover");
console.log("seat-ring-summary "+JSON.stringify({elapsedMs:Date.now()-started,results}));
