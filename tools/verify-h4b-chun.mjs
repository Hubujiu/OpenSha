import {checkCollectionChoices} from "./choice-controls.mjs";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
import {newMatch,submit,restore,encode,trySubmit,checkState,perspective} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {chunHero,chunSkill,chunRange} from "../tests/collection-reference.ts";
import {chunDecision} from "../tests/h4b-chun-policy.ts";
import {publicVoiceEvents,heroVoiceQueue} from "../ui/hero-voice.ts";
import {distance} from "../engine/rules.ts";
const dir=".nsh/verify/chun";
mkdirSync(dir,{recursive:true});
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
const mode=pilotIdentity(5,chunHero.versionKey),stats=[],runs=[];
const sha=s=>createHash("sha256").update(s).digest("hex");
const exits=s=>s.people.find(p=>p.general===chunHero.versionKey)?.equipmentExits??0;
const kinds=["both","slash","range","none","disabled"];
for(const kind of kinds){
 let found=false;
 for(let seed=0;seed<30&&!found;seed++){
  let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]},branches=[],costs=[],losses=0,used=0,declined=0,remote=0,restores=0;
  for(let step=0;m.state.prompt&&step<3000;step++){
   const g=m.state,q=g.prompt,a=chunDecision(g,kind==="disabled"?"both":kind,kind!=="slash",kind!=="disabled"),before=project(g);
   const p=g.players[q.actor],activating=a.type==="activate"&&a.name===chunSkill.key;
   const own=p.general?.versionKey===chunHero.versionKey;
   let far=own&&a.type==="play"&&a.target!==null&&q.kind==="play"&&
      ["顺手牵羊","兵粮寸断"].includes(g.scenario.cards[a.card].name)&&distance(g,q.actor,a.target,a.card)>1;
   if(far){
    assert.ok(g.turn.flags.includes(chunRange));
    const other={...g,turn:{...g.turn,flags:g.turn.flags.filter(x=>x!==chunRange)}};
    assert.ok(!perspective(other,q.actor).actions.some(x=>JSON.stringify(x)===JSON.stringify(a)));
    remote++;
   }
   const isPay=before.pilot.collection?.stage==="pay",isSlash=before.pilot.collection?.stage==="target";
   if(isPay||isSlash){
    assert.deepEqual(restore(mode,encode(m)).state,g);
    assert.equal(perspective(g,(q.actor+1)%g.players.length).actions.length,0);
    restores++;
   }
   if(activating){
    assert.ok(own&&g.turn.phase==="play");
    costs.push(3-exits(before));
   }
   m=submit(m,a);checkState(m.state);
   const after=project(m.state);
   losses+=Math.max(0,exits(after)-exits(before));
   trace.moves.push({action:command(a),next:after});
   if(isPay||isSlash||activating){
    assert.equal(trySubmit(m,a).accepted,false);
    assert.deepEqual(restore(mode,encode(m)).state,m.state);
    restores++;
   }
   if(isSlash){
    if(a.index===q.options.length-1){assert.ok(!after.modes.includes(3));declined++;}
    else {assert.ok(after.modes.includes(3));assert.equal(after.usage.attacks,before.usage.attacks);used++;}
   }
   const events=m.state.events.filter(e=>e.seq>g.sequence);
   for(const e of events.filter(e=>e.type==="skill"&&e.origin?.versionKey===chunHero.versionKey)){
    assert.equal(e.origin.skillId,chunSkill.id);assert.equal(e.origin.sourceId,"printed");
    branches.push(e.origin.branchId);
   }
   const queue=heroVoiceQueue([]);queue.reset("chun",g.sequence);queue.observe(publicVoiceEvents("chun",events));assert.equal(queue.take(),undefined);
   if(m.state.prompt?.kind==="play"&&m.state.players[m.state.prompt.actor].general?.versionKey===chunHero.versionKey&&m.state.turn.flags.includes(chunSkill.key))
    assert.equal(perspective(m.state,m.state.prompt.actor).actions.some(x=>x.type==="activate"&&x.name===chunSkill.key),false);
  }
  const ok=m.state.result&& (kind==="disabled"?branches.length===0&&costs.length===0:branches.includes(kind));
  if(!ok)continue;
  found=true;
  // Preserve the former NSH long seed0 both regression in the unbounded real proof driver.
  if(kind==="both"){assert.equal(seed,0,"original full seed0 both must still finish");assert.equal(losses,3);assert.ok(used>0&&branches.length>0);}
  const saved=restore(mode,encode(m));assert.deepEqual(saved.state,m.state);assert.equal(encode(saved),encode(m));
  const path=dir+"/"+kind+".ndjson",data=JSON.stringify(trace)+"\n";
  writeFileSync(path,data);
  const result=spawnSync(runner,["verify",path],{encoding:"utf8"});
  assert.equal(result.status,0,result.stderr);
  const evidence={kind,seed,steps:trace.moves.length,result:m.state.result,branches,costs,losses,used,declined,remote,restores,traceSHA:sha(data),saveSHA:sha(encode(m))};
  console.log(result.stdout.trim(),JSON.stringify(evidence));stats.push(evidence);runs.push(trace);
 }
 assert.ok(found,"no complete branch "+kind);
}
assert.ok(stats.some(s=>s.used));assert.ok(stats.some(s=>s.declined));assert.ok(stats.some(s=>s.remote));
assert.deepEqual([...new Set(stats.flatMap(s=>s.costs))].sort(),[0,1,2,3]);
const trace=runs[0],pay=trace.moves.findIndex(m=>m.next.pilot.collection?.stage==="pay"),slash=trace.moves.findIndex(m=>m.next.pilot.collection?.stage==="target");
for(const [name,i,mutate] of [
 ["forged-loss",pay,m=>m.next.people[m.next.owner].equipmentExits=1],
 ["forged-payment",pay+1,m=>m.next.pilot.collection.selected=[]],
 ["forged-range",pay,m=>m.next.flags.push(chunRange)],
 ["omitted-slash",slash,m=>{delete m.next.pilot.collection}],
 ["forged-target",slash,m=>{m.next.pilot.collection.choices[0]=m.next.owner}],
]){
 assert.ok(i>=0);
 const t=structuredClone(trace);mutate(t.moves[i]);
 const prev=i===0?t.initial:t.moves[i-1].next;
 assert.throws(()=>certify(prev,t.moves[i].next,t.moves[i].action));
 const path=dir+"/"+name+".ndjson";writeFileSync(path,JSON.stringify(t)+"\n");
 const r=spawnSync(runner,["verify",path],{encoding:"utf8"});assert.equal(r.status,1,name);
 console.log(name,r.stderr.trim());
}
writeFileSync(dir+"/summary.json",JSON.stringify(stats,null,2)+"\n");
assert.deepEqual(checkCollectionChoices(runs,dir,["pay","target"]),{windows:{pay:32,target:20},count:242});
