import {legacyTranscript} from "./legacy-replay.mjs";
import {checkOfferChoices,checkOfferBallots} from "./choice-controls.mjs";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {chooseBotAction,newMatch,perspective,submit,trySubmit,restore,encode,checkState} from "../engine/index.ts";
import {command,project,certify} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {fourthA} from "./fixtures/h4a-reference.mjs";
import {heroVoiceQueue,publicVoiceEvents} from "../ui/hero-voice.ts";
import {skillTitle} from "../ui/labels.ts";
const dir=".nsh/verify/h4a-man",version="msgs-3300-classic",profile=fourthA.find(h=>h.versionKey===version),mode=pilotIdentity(5,version);
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
mkdirSync(dir,{recursive:true});
const hash=v=>createHash("sha256").update(v).digest("hex");
const expected=["sk-3301/discard","sk-3301/flip","sk-3302/discard","sk-3302/heal"],seen=new Map();
assert.equal(mode.identity.generals.at(-1).revision,profile.revision);
assert.throws(()=>pilotIdentity(4,version));assert.throws(()=>pilotIdentity(5,profile.name));
function decide(g,variant){
  const v=perspective(g,g.prompt.actor),index=v.candidates.findIndex(h=>h.versionKey===version);
  if(g.draft&&index>=0)return v.actions[index];
  if(v.prompt?.kind==="pick"&&/^(峻刑|御策)/.test(v.prompt.title)){
    if(variant%2&&/选择后果/.test(v.prompt.title))return v.actions.at(-1);
    return v.actions[0];
  }
  return v.actions.find(a=>a.type==="activate"&&a.name.startsWith(version+"/"))??chooseBotAction(v);
}
function verify(path,trace,reject=false,revision){
  writeFileSync(path,JSON.stringify(trace)+"\n");
  const r=spawnSync(runner,["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,reject?1:0,r.stderr);
  if(revision!==undefined)assert(r.stderr.includes("rejected after revision "+revision+","),r.stderr);
  console.log((r.stderr+r.stdout).trim());
}
const runs=[];
let mutationTests=0;
for(const [seed,variant] of [[1,1],[2,0]]){
  let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]},mid=0,selected=false,origins=0;
  const queue=heroVoiceQueue([]);queue.reset(version);
  while(m.state.prompt&&trace.moves.length<5000){
    const prev=m.state,q=prev.prompt,a=decide(prev,variant);
    if(prev.draft&&perspective(prev,q.actor).candidates.some(h=>h.versionKey===version))selected=true;
    if(q.kind==="pick"){
      const other=perspective(prev,(q.actor+1)%prev.players.length);
      assert.equal(other.prompt.title,"选择中");assert.equal(other.prompt.options.length,0);assert.equal(other.actions.length,0);
      if(/^(峻刑|御策)/.test(q.title)){
        assert.deepEqual(restore(mode,encode(m)).state,m.state);mid++;
      }
    }
    const saved=encode(m);const stale=trySubmit(m,{...a,at:prev.revision+1});
    assert.equal(stale.accepted,false);assert.equal(encode(stale.match),saved);
    m=submit(m,a);checkState(m.state);
    const before=project(prev),next=project(m.state),c=command(a);
    trace.moves.push({action:c,next});
    const events=perspective(m.state,0).events.filter(e=>e.seq>prev.sequence),feed=publicVoiceEvents(version,events);
    queue.observe(feed);assert.equal(queue.take(),undefined);
    for(const e of feed){
      if(e.address?.kind!=="skill"||e.address.versionKey!==version)continue;
      const key=e.address.skillId+"/"+e.address.branchId,event=events.find(x=>x.seq===e.seq),general=m.state.players[event.actor].general;
      assert.ok(expected.includes(key));assert.equal(e.address.sourceId,"printed");assert.equal(general.versionKey,version);
      assert.equal(general.revision,profile.revision);assert.equal(event.type,"skill");
      assert.equal(event.name,skillTitle(version+"/"+e.address.skillId));assert.ok(general.skills.includes(version+"/"+e.address.skillId));
      seen.set(key,(seen.get(key)??0)+1);origins++;
      assert.deepEqual(restore(mode,encode(m)).state,m.state);mid++;
      if(key==="sk-3301/flip"){
        assert.equal(before.pilot.tag,"familyReply");assert.equal(before.actor===before.owner,false);
        const target=next.people[before.actor];assert.deepEqual(target.edits.filter(e=>e.kind===7),[{kind:7,value:before.owner}]);
        assert.equal(next.people.flatMap(p=>p.edits).filter(e=>e.kind===7).length,1);
        if(mutationTests===0){
          const mutations=[
            ...[4,5,6].map(kind=>["wrong-code-"+kind,t=>{t.people[before.actor].edits.find(e=>e.kind===7).kind=kind}]),
            ["wrong-source",t=>{t.people[before.actor].edits.find(e=>e.kind===7).value=before.actor}],
            ["missing",t=>{t.people[before.actor].edits=t.people[before.actor].edits.filter(e=>e.kind!==7);t.people[before.actor].status.faceDown=!t.people[before.actor].status.faceDown}],
          ];
          for(const [name,mutate] of mutations){
            const bad=structuredClone(next);mutate(bad);
            assert.throws(()=>certify(before,bad,c),name);
            // Full trace through the first invalid transition, not a fabricated starting state.
            const negative=structuredClone(trace);negative.moves.at(-1).next=bad;
            verify(dir+"/"+name+".ndjson",negative,true);mutationTests++;
          }
        }
      }
    }
  }
  assert.ok(selected);assert.ok(m.state.result);assert.ok(mid>0);assert.ok(origins>0);
  const data=encode(m);assert.equal(encode(restore(mode,data)),data);
  const path=dir+"/seed-"+seed+"-"+variant;
  verify(path+".ndjson",trace);
  runs.push(trace);
  if(seed===1){
    const old=legacyTranscript(trace);
    assert.equal(old.moves[7].next.pilot.tag,"manJunReply");
    verify(path+".legacy.ndjson",old);
    old.moves[7].next.pilot.tag="";
    verify(path+".legacy-no-reply.ndjson",old,true,7);
  }
  if(seed===2&&variant===0)checkOfferChoices(trace,"family",[[6,"price"],[7,"price"],[8,"reply"],[23,"show"],[68,"reply"]]);
  const evidence={version,revision:profile.revision,seed,variant,steps:trace.moves.length,result:m.state.result,origins,midRestores:mid,saveSHA:hash(data),traceSHA:hash(JSON.stringify(trace)+"\n")};
  console.log(JSON.stringify(evidence));writeFileSync(path+".json",JSON.stringify(evidence,null,2)+"\n");
}
assert.deepEqual([...seen.keys()].sort(),expected.slice().sort());assert.equal(mutationTests,5);console.log(JSON.stringify({branches:Object.fromEntries(seen),hostMutationRejects:mutationTests}));
checkOfferBallots(runs,dir,["price","show","reply"]);
