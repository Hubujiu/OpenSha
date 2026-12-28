import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {hero} from "../../engine/abilities/xc.ts";
import {identity} from "../../.nsh/xc/standard/identity.ts";
import {newMatch,submit,encode,restore,trySubmit} from "../../.nsh/xc/engine/match.ts";
import {chooseBotAction,perspective,checkState,legalActions} from "../../.nsh/xc/engine/index.ts";
import {project,command} from "../../.nsh/xc/engine/kernel.ts";
import {sealScenario} from "../../.nsh/xc/engine/ruleset/pack.ts";
const hash=s=>createHash("sha256").update(s).digest("hex");
const base=identity(4),root=".nsh/xc/",seed=Number(process.argv[2]??0);
const scenario=sealScenario({...base,id:"xc-"+hero.versionKey+"-"+hero.revision,identity:{
  roles:base.identity.roles,generals:[...base.identity.generals.slice(0,11),hero]}});
let m=newMatch(scenario,seed),owner;
const trace={initial:project(m.state),moves:[]},events=[],branches=new Set();
while(!m.state.result){
  const s=m.state,q=s.prompt,view=perspective(s,q.actor);
  assert.ok(s.revision<900);
  const index=view.candidates.findIndex(h=>h.versionKey===hero.versionKey);
  if(index>=0)owner=q.actor;
  const offer=q.kind==="pick" && q.title.startsWith("睦阵");
  const guard=q.kind==="pick" && q.title.startsWith("固营 · 选择");
  const pay=q.kind==="pick" && q.title.startsWith("固营 · 准备");
  if(pay){assert.equal(q.actor,owner);assert.deepEqual(perspective(s,(owner+1)%4).prompt.options,[])}
  if(guard){
    assert.equal(q.actor,s.turn.seat);
    assert.notEqual(q.actor,owner);
    assert.deepEqual(perspective(s,owner).prompt.options,[]);
    assert.deepEqual(restore(scenario,encode(m)).state,s);
  }
  const action=pay?view.actions[0]:guard?(branches.has("sk-2902/give")?view.actions.at(-1):view.actions[0]):offer?view.actions[0]:index>=0?legalActions(s).find(x=>x.type==="choose" && x.index===index):chooseBotAction(view);
  const before=JSON.stringify(s);
  for(const bad of [{...action,at:-1},{...action,actor:(action.actor+1)%4}]){
    const rejected=trySubmit(m,bad);
    assert.equal(rejected.accepted,false);
    assert.equal(rejected.match,m);
  }
  if(offer){
    assert.deepEqual(perspective(s,(owner+1)%4).prompt.options,[]);
    const cancelled=submit(m,view.actions.at(-1));
    assert.deepEqual(cancelled.state.xc,s.xc);
    assert.equal(cancelled.state.sequence,s.sequence);
  }
  m=submit(m,action);
  const next=m.state;
  checkState(next);
  assert.equal(JSON.stringify(s),before);
  trace.moves.push({action:command(m.moves.at(-1)),next:project(next)});
  if(owner===undefined || next.draft)continue;
  assert.equal(next.players[owner].general.versionKey,hero.versionKey);
  const spectator=perspective(next,(owner+1)%4);
  assert.ok(!("xc" in spectator));
  for(const e of spectator.events.filter(e=>e.seq>s.sequence && e.origin?.versionKey)){
    assert.equal(e.actor,owner);
    assert.equal(e.origin.versionKey,hero.versionKey);
    events.push({at:next.revision,seq:e.seq,...e.origin});
    const key=e.origin.skillId+"/"+e.origin.branchId;
    if(!branches.has(key)){
      branches.add(key);
      m=restore(scenario,encode(m));
      assert.deepEqual(m.state,next);
    }
  }
}
const raw=encode(m);
assert.deepEqual(restore(scenario,raw).state,m.state);
assert.throws(()=>restore(scenario,JSON.stringify({...JSON.parse(raw),scenario:"wrong"})));
const file=root+seed+".trace.ndjson",data=JSON.stringify(trace)+"\n";
writeFileSync(file,data);
console.log(seed,owner,m.state.revision,m.state.result,[...branches]);
execFileSync(root+"formal/.lake/build/bin/rules",["verify",file],{stdio:"inherit"});
const record={versionKey:hero.versionKey,seed,owner,steps:m.state.revision,result:m.state.result,events,
  saveSha256:hash(raw),traceSha256:hash(data)};
writeFileSync(root+seed+".json",JSON.stringify(record,null,2)+"\n");
