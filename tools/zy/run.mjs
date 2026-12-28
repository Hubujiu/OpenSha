import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {hero} from "../../engine/abilities/zy.ts";
import {identity} from "../../.nsh/zy/standard/identity.ts";
import {newMatch,submit,encode,restore,trySubmit} from "../../.nsh/zy/engine/match.ts";
import {chooseBotAction,perspective,checkState,legalActions} from "../../.nsh/zy/engine/index.ts";
import {project,command} from "../../.nsh/zy/engine/kernel.ts";
import {sealScenario} from "../../.nsh/zy/engine/ruleset/pack.ts";
const hash=s=>createHash("sha256").update(s).digest("hex");
const seats=Number(process.argv[3]??5),base=identity(seats),root=".nsh/zy/",seed=Number(process.argv[2]??1);
const label=seats===5?String(seed):seats+"-"+seed;
const scenario=sealScenario({...base,id:"zy-"+hero.versionKey+"-"+hero.revision+(seats===5?"":"-"+seats),identity:{
  roles:base.identity.roles,generals:[...base.identity.generals.slice(0,seats*3-1),hero]}});
let m=newMatch(scenario,seed),owner;
const trace={initial:project(m.state),moves:[]},events=[],branches=new Set();
let skipDue=false;
while(!m.state.result){
  const s=m.state,q=s.prompt,view=perspective(s,q.actor);
  assert.ok(s.revision<900);
  const index=view.candidates.findIndex(h=>h.versionKey===hero.versionKey);
  if(index>=0)owner=q.actor;
  const offer=q.kind==="pick" && /^(直辩|御严) · /.test(q.title);
  let pick=0;
  if(offer){
    const stage=s.zy.stage;
    if(stage==="target")pick=q.options.findIndex(o=>o.target!=null && Object.keys(s.players[o.target].equipment).length);
    if(stage==="first" || stage==="second")pick=q.options.reduce((best,o,i)=>scenario.cards[o.card].rank>scenario.cards[q.options[best].card].rank?i:best,0);
    if(stage==="reward")pick=q.options.findIndex(o=>o.label.startsWith("背水"));
    if(stage==="guard" && seed%2)pick=q.options.length-1;
  }
  const action=offer?view.actions[Math.max(0,pick)]:index>=0?legalActions(s).find(x=>x.type==="choose" && x.index===index):chooseBotAction(view);
  const before=JSON.stringify(s);
  for(const bad of [{...action,at:-1},{...action,actor:(action.actor+1)%seats}]){
    const rejected=trySubmit(m,bad);
    assert.equal(rejected.accepted,false);
    assert.equal(rejected.match,m);
  }
  if(offer){
    const stage=s.zy.stage;
    assert.equal(q.actor,s.zy.actor);
    if(stage!=="guard" && stage!=="second")assert.equal(q.actor,owner);
    assert.deepEqual(perspective(s,(q.actor+1)%seats).prompt.options,[]);
    assert.deepEqual(restore(scenario,encode(m)).state,s);
    const illegal=trySubmit(m,{...action,index:q.options.length});
    assert.equal(illegal.accepted,false);
    assert.equal(illegal.match,m);
    if(stage==="target" || stage==="reward"){
      const declined=submit(m,view.actions.at(-1));
      assert.ok(!declined.state.events.some(e=>e.seq>s.sequence && e.origin?.skillId==="sk-3687"));
    }
  }
  const alt=offer && s.zy.stage==="first" && view.actions.length>1
    ?submit(m,view.actions[(pick+1)%view.actions.length]).state:null;
  m=submit(m,action);
  const next=m.state;
  checkState(next);
  if(offer && s.zy.stage==="first"){
    assert.equal(next.sequence,s.sequence);
    assert.deepEqual(next.players[owner].hand,s.players[owner].hand);
    const other=perspective(next,next.prompt.actor);
    assert.ok(!("zy" in other));
    if(alt){
      assert.notEqual(alt.zy.first,next.zy.first);
      for(let seat=0;seat<seats;seat++)if(seat!==owner)
        assert.deepEqual(perspective(next,seat),perspective(alt,seat));
    }
  }
  for(const e of next.events.filter(e=>e.seq>s.sequence && e.actor===owner)){
    if(e.origin?.branchId==="both")skipDue=true;
    if(skipDue && e.phase==="draw"){
      assert.equal(e.type,"skip");
      skipDue=false;
    }
  }
  assert.equal(JSON.stringify(s),before);
  trace.moves.push({action:command(m.moves.at(-1)),next:project(next)});
  if(owner===undefined || next.draft)continue;
  assert.equal(next.players[owner].general.versionKey,hero.versionKey);
  const spectator=perspective(next,(owner+1)%seats);
  assert.ok(!("zy" in spectator));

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
assert.equal(m.state.players[owner].general.revision,41803);
assert.ok(events.length>0);
assert.ok(!skipDue);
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
