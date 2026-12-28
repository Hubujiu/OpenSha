import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {newMatch,submit,restore,encode,trySubmit,checkState,perspective} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {renDecision} from "../tests/h4b-ren-policy.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {renHero,renSkill} from "../engine/abilities/h4b-ren.ts";
import {publicVoiceEvents,heroVoiceQueue} from "../ui/hero-voice.ts";
const dir=".nsh/verify/h4b-ren";
mkdirSync(dir,{recursive:true});
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
const mode=pilotIdentity(5,renHero.versionKey),stats=[];
const sha=s=>createHash("sha256").update(s).digest("hex");
const runs=[];
for(const accept of [true,false]){
  let found=false;
  for(let seed=0;seed<30&&!found;seed++){
    let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]},offers=[],origins=0,skips=0;
    while(m.state.prompt&&trace.moves.length<5000){
      const g=m.state,q=g.prompt,a=renDecision(g,accept);
      const isOffer=q.kind==="pick"&&q.title==="据守 · 摸三张并翻面";
      if(isOffer){
        assert.equal(g.players[q.actor].general.versionKey,renHero.versionKey);
        assert.equal(perspective(g,(q.actor+1)%g.players.length).actions.length,0);
        const restored=restore(mode,encode(m));assert.deepEqual(restored.state,m.state);
      }
      m=submit(m,a);checkState(m.state);trace.moves.push({action:command(a),next:project(m.state)});
      const events=m.state.events.filter(e=>e.seq>g.sequence),voice=events.filter(e=>e.type==="skill"&&e.origin?.versionKey===renHero.versionKey);
      if(isOffer){
        offers.push(trace.moves.length-1);
        assert.equal(trySubmit(m,a).accepted,false);
        assert.deepEqual(restore(mode,encode(m)).state,m.state);
        assert.equal(voice.length,accept?1:0);
        if(accept)assert.deepEqual(voice[0].origin,{versionKey:renHero.versionKey,skillId:renSkill.id,sourceId:"printed",branchId:"base"});
        else assert.equal(events.filter(e=>e.type==="flip"&&e.actor===q.actor).length,0);
      }
      origins+=voice.length;
      skips+=events.filter(e=>e.type==="flip"&&e.active===false&&m.state.players[e.actor]?.general?.versionKey===renHero.versionKey).length;
      const queue=heroVoiceQueue([]);
      queue.reset("ren",g.sequence);queue.observe(publicVoiceEvents("ren",events));assert.equal(queue.take(),undefined);
    }
    if(!offers.length||!m.state.result||accept&&!skips)continue;
    found=true;
    assert.equal(encode(restore(mode,encode(m))),encode(m));
    const path=dir+"/seed-"+seed+"-"+Number(accept)+".ndjson",data=JSON.stringify(trace)+"\n";
    writeFileSync(path,data);
    const result=spawnSync(runner,["verify",path],{encoding:"utf8"});
    if(result.status!==0)throw Error(result.stderr||String(result.error));
    console.log(result.stdout.trim());
    const evidence={seed,accept,offers:offers.length,origins,skips,steps:trace.moves.length,result:m.state.result,traceSHA:sha(data),saveSHA:sha(encode(m))};
    stats.push(evidence);runs.push({trace,offers,accept});console.log(evidence);
  }
  assert.ok(found,"expected terminal policy "+accept);
}
const run=runs[0],n=run.offers[0];
for(const [name,mutate] of [
  ["changed-choice",t=>{t.moves[n].action.choice=1}],
  ["wrong-owner-edit",t=>{const f=t.moves[n].next,p=f.people.find(p=>p.edits.some(e=>e.kind===4)),q=f.people.find(x=>x!==p);p.edits=p.edits.filter(e=>e.kind!==4);q.edits.push({kind:4,value:0})}],
  ["missing-flip",t=>{const f=t.moves[n].next,p=f.people.find(p=>p.edits.some(e=>e.kind===4));p.edits=p.edits.filter(e=>e.kind!==4);p.status.faceDown=!p.status.faceDown}],
]){
  const t=structuredClone(run.trace);mutate(t);
  const path=dir+"/"+name+".ndjson";writeFileSync(path,JSON.stringify(t)+"\n");
  const result=spawnSync(runner,["verify",path],{encoding:"utf8"});
  assert.equal(result.status,1,name);assert.match(result.stderr,/rejected after revision|invalid pilot continuation/);console.log(name,result.stderr.trim());
}
writeFileSync(dir+"/summary.json",JSON.stringify(stats,null,2)+"\n");
