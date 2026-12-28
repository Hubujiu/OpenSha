import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {hero} from "../../engine/abilities/xj.ts";
import {identity} from "../../.nsh/xj/standard/identity.ts";
import {newMatch,submit,encode,restore,trySubmit} from "../../.nsh/xj/engine/match.ts";
import {chooseBotAction,perspective,checkState,legalActions} from "../../.nsh/xj/engine/index.ts";
import {project,command} from "../../.nsh/xj/engine/kernel.ts";
import {sealScenario} from "../../.nsh/xj/engine/ruleset/pack.ts";
const hash=s=>createHash("sha256").update(s).digest("hex");
const seats=Number(process.argv[3]??4),base=identity(seats),root=".nsh/xj/",seed=Number(process.argv[2]??1);
const label=seats===4?String(seed):seats+"-"+seed;
const scenario=sealScenario({...base,id:"xj-"+hero.versionKey+"-"+hero.revision+(seats===4?"":"-"+seats),identity:{
  roles:base.identity.roles,generals:[...base.identity.generals.slice(0,seats*3-1),hero]}});
let m=newMatch(scenario,seed),owner;
const trace={initial:project(m.state),moves:[]},events=[],branches=new Set();
while(!m.state.result){
  const s=m.state,q=s.prompt,view=perspective(s,q.actor);
  assert.ok(s.revision<900);
  const index=view.candidates.findIndex(h=>h.versionKey===hero.versionKey);
  if(index>=0)owner=q.actor;
  const offer=q.kind==="pick" && /^(博名|恶荐) · /.test(q.title);
  const action=offer?view.actions[0]:index>=0?legalActions(s).find(x=>x.type==="choose" && x.index===index):chooseBotAction(view);
  const before=JSON.stringify(s);
  for(const bad of [{...action,at:-1},{...action,actor:(action.actor+1)%seats}]){
    const rejected=trySubmit(m,bad);
    assert.equal(rejected.accepted,false);
    assert.equal(rejected.match,m);
  }
  if(offer){
    assert.equal(owner,q.actor);
    const illegal=trySubmit(m,{...action,index:q.options.length});
    assert.equal(illegal.accepted,false);
    assert.equal(illegal.match,m);
    if(s.xj.ejian || s.xj.bm?.stage==="use")
      assert.deepEqual(restore(scenario,encode(m)).state,s);
    assert.deepEqual(perspective(s,(owner+1)%seats).prompt.options,[]);
    const cancelled=submit(m,view.actions.at(-1));
    assert.equal(s.players[owner].general.name,"许靖");
    if(!q.title.includes("摸牌"))assert.ok(!cancelled.state.events.some(e=>e.seq===s.sequence+1 && e.origin?.skillId===(q.title.startsWith("恶荐")?"sk-2690":"sk-2689") && e.origin.branchId===(q.title.includes("目标")?"grant":q.title.includes("展示")?"reveal":"use")));
  }
  m=submit(m,action);
  const next=m.state;
  checkState(next);
  assert.equal(JSON.stringify(s),before);
  trace.moves.push({action:command(m.moves.at(-1)),next:project(next)});
  if(owner===undefined || next.draft)continue;
  assert.equal(next.players[owner].general.versionKey,hero.versionKey);
  const spectator=perspective(next,(owner+1)%seats);
  assert.ok(!("xj" in spectator));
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
assert.equal(m.state.players[owner].general.revision,36611);
assert.ok(events.length>0);
const raw=encode(m);
assert.deepEqual(restore(scenario,raw).state,m.state);
assert.throws(()=>restore(scenario,JSON.stringify({...JSON.parse(raw),scenario:"wrong"})));
const file=root+label+".trace.ndjson",data=JSON.stringify(trace)+"\n";
writeFileSync(file,data);
console.log(seed,owner,m.state.revision,m.state.result,[...branches]);
execFileSync(root+"formal/.lake/build/bin/rules",["verify",file],{stdio:"inherit"});
const record={versionKey:hero.versionKey,seats,seed,owner,steps:m.state.revision,result:m.state.result,events,
  saveSha256:hash(raw),traceSha256:hash(data)};
writeFileSync(root+label+".json",JSON.stringify(record,null,2)+"\n");
