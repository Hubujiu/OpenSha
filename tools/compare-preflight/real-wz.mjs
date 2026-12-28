import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync,spawnSync} from "node:child_process";
import {hero} from "../../engine/abilities/wz.ts";
import {mkdirSync} from "node:fs";
import {pilotIdentity} from "../../standard/hero-pilot.ts";
import {newMatch,submit,encode,restore,trySubmit} from "../../engine/match.ts";
import {chooseBotAction,perspective,checkState,legalActions} from "../../engine/index.ts";
import {project,command} from "../../engine/kernel.ts";
const hash=s=>createHash("sha256").update(s).digest("hex");
const seats=5,root=".nsh/wz-formal/",seed=Number(process.argv[2]??1),label=String(seed);
const scenario=pilotIdentity(seats,hero.versionKey);
mkdirSync(root,{recursive:true});
let m=newMatch(scenario,seed),owner;
const trace={initial:project(m.state),moves:[]},events=[],branches=new Set();
while(!m.state.result){
  const s=m.state,q=s.prompt,view=perspective(s,q.actor);
  assert.ok(s.revision<900);
  const index=view.candidates.findIndex(h=>h.versionKey===hero.versionKey);
  if(index>=0)owner=q.actor;
  const offer=q.kind==="pick" && /^殉义 · /.test(q.title);
  const mark=offer && s.wz.pending.stage==="mark" && process.argv.includes("--nonlord")
    ?view.prompt.options.findIndex(o=>o.target!==s.first):0;
  const action=offer?view.actions[mark]:index>=0?legalActions(s).find(x=>x.type==="choose" && x.index===index):chooseBotAction(view);
  const before=JSON.stringify(s);
  for(const bad of [{...action,at:-1},{...action,actor:(action.actor+1)%seats}]){
    const rejected=trySubmit(m,bad);
    assert.equal(rejected.accepted,false);
    assert.equal(rejected.match,m);
  }
  if(offer){
    const stage=s.wz.pending.stage;
    assert.equal(q.actor,s.wz.pending.actor);
    if(stage!=="discard")assert.equal(q.actor,owner);
    assert.deepEqual(perspective(s,(q.actor+1)%seats).prompt.options,[]);
    assert.deepEqual(restore(scenario,encode(m)).state,s);
    const illegal=trySubmit(m,{...action,index:q.options.length});
    assert.equal(illegal.accepted,false);
    assert.equal(illegal.match,m);
    if(stage==="replace"){
      const declined=submit(m,view.actions.at(-1));
      assert.equal(declined.state.wz.partner,undefined);
      assert.ok(!declined.state.events.some(e=>e.seq>s.sequence && e.origin?.branchId==="replace"));
    }
  }
  m=submit(m,action);
  const next=m.state;
  checkState(next);
  assert.equal(JSON.stringify(s),before);
  trace.moves.push({action:command(m.moves.at(-1)),next:project(next)});
  if(owner===undefined || next.draft)continue;
  assert.equal(next.players[owner].general.versionKey,hero.versionKey);
  const spectator=perspective(next,(owner+1)%seats);
  assert.ok(!("wz" in spectator));
  assert.equal(spectator.yi,next.wz.partner);
  for(const e of spectator.events.filter(e=>e.seq>s.sequence && e.origin?.versionKey)){
    assert.equal(e.actor,owner);
    assert.equal(e.origin.versionKey,hero.versionKey);
    events.push({at:next.revision,seq:e.seq,target:e.target,...e.origin});
    const key=e.origin.skillId+"/"+e.origin.branchId;
    if(!branches.has(key)){
      branches.add(key);
      m=restore(scenario,encode(m));
      assert.deepEqual(m.state,next);
    }
  }
}
if(owner===undefined){console.log("SEED_OMITS_WZ",seed);process.exit(3);}
assert.equal(m.state.players[owner].general.revision,35257);
assert.ok(events.length>0);
const raw=encode(m);
assert.deepEqual(restore(scenario,raw).state,m.state);
assert.throws(()=>restore(scenario,JSON.stringify({...JSON.parse(raw),scenario:"wrong"})));
const file=root+label+".trace.ndjson",data=JSON.stringify(trace)+"\n";
writeFileSync(file,data);
console.log(seed,owner,m.state.revision,m.state.result,[...branches]);
execFileSync("formal/.lake/build/bin/rules",["verify",file],{stdio:"inherit"});
const openingIndex=trace.moves.findIndex((_,i)=>events.some(e=>e.at===trace.moves[i].next.revision&&e.branchId==="mark"));
assert.ok(openingIndex>=0);
for(const [name,mutate] of [["wrong-actor",a=>{a.actor=(a.actor+1)%seats;}],["out-of-range",a=>{a.choice=99;}]]) {
  const malformed=structuredClone(trace);
  mutate(malformed.moves[openingIndex].action);
  const target=root+label+"."+name+".ndjson";
  writeFileSync(target,JSON.stringify(malformed)+"\n");
  const rejected=spawnSync("formal/.lake/build/bin/rules",["verify",target],{encoding:"utf8"});
  assert.equal(rejected.status,1,name);
  assert.match(rejected.stderr,/rejected after revision/);
}
const record={versionKey:hero.versionKey,seats,seed,owner,steps:m.state.revision,result:m.state.result,events,leanRejected:["wrong-actor","out-of-range"],
  saveSha256:hash(raw),traceSha256:hash(data)};
writeFileSync(root+label+".json",JSON.stringify(record,null,2)+"\n");
