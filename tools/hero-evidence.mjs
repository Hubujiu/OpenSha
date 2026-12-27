// One record per version, created only after the existing driver has checked
// its actual seeded games, save equality, counterexamples and Lean replay.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {perspective,encode,restore} from "../engine/index.ts";
import {pilotSpeech} from "../ui/hero-voice.ts";
import {distance} from "../engine/rules.ts";

const sha=x=>createHash("sha256").update(x).digest("hex");
const records=new WeakMap();

export function trackPilot(trace,mode,seed,policy=0){
  const hero=mode.identity.generals.at(-1),key=hero.versionKey;
  const stream=pilotSpeech(),events=[];
  stream.reset(mode.id,0);
  const record={seed,policy,events};
  records.set(trace,record);
  return (m,after)=>{
    const g=m.state;
    if(g.draft)return;
    const p=g.players.find(q=>q.general?.versionKey===key);
    assert.ok(p,key+" was not selected at seed "+seed);
    if(record.seat===undefined){
      record.seat=p.seat;
      record.draftedAt=g.revision;
      assert.equal(p.general.name,hero.name);
      assert.equal(p.general.faction,hero.faction);
      if((key==="msgs-2200-classic" || key==="msgs-3521-classic") && seed===1){
        const out=distance(g,p.seat,2),back=distance(g,2,p.seat);
        assert.deepEqual([out,back],[1,2]);
        record.silentQuery={skill:key==="msgs-3521-classic"?"sk-3522":"sk-2201",to:2,out,back};
      }
    }
    const delta=g.events.filter(e=>e.seq>after && e.type==="skill" && e.origin);
    if(delta.length){
      const view=perspective(g,(p.seat+1)%g.players.length);
      // The same committed source cannot authorize a concealed speaker,
      // another version, another skill or an unrelated origin.
      if(!record.speechGuards){
        const e=delta[0],guard=pilotSpeech();
        const reject=(event,players=view.players)=>{
          guard.reset(mode.id,after);
          assert.deepEqual(guard.observe({...view,events:[event],players},after),[]);
          assert.equal(guard.take(),undefined);
        };
        reject(e,view.players.map(q=>q.seat===p.seat?{...q,concealed:true}:q));
        for(const patch of [{sourceId:"acquired"},{versionKey:key+"-wrong"},{skillId:"sk-0"}])
          reject({...e,origin:{...e.origin,...patch}});
        record.speechGuards=["concealed","source","version","skill","duplicate","restore-watermark"];
      }
      const observed=stream.observe(view,after).filter(x=>x.address.kind==="skill");
      assert.equal(observed.length,delta.length);
      for(const [i,e] of delta.entries()){
        assert.equal(e.actor,p.seat);
        assert.equal(e.origin.versionKey,key);
        assert.equal(observed[i].seq,e.seq);
        assert.deepEqual(observed[i].address,{kind:"skill",...e.origin});
        events.push({at:g.revision,seq:e.seq,skill:e.origin.skillId,source:e.origin.sourceId,
          branch:e.origin.branchId,clip:observed[i].available?"registered":"missing"});
      }
      assert.deepEqual(stream.observe(view,after),[]);
      const restored=pilotSpeech();
      let resumed=view;
      if(!record.resumeAt && !g.result){
        const saved=encode(m),loaded=restore(mode,saved);
        assert.equal(encode(loaded),saved);
        assert.equal(loaded.state.sequence,g.sequence);
        resumed=perspective(loaded.state,view.viewer);
        record.resumeAt={revision:g.revision,sequence:g.sequence};
      }
      restored.reset(mode.id,g.sequence);
      assert.deepEqual(restored.observe(resumed,0),[]);
      assert.equal(restored.take(),undefined);
    }
    if(g.result){
      record.result=g.result;
      record.moves=g.revision;
      record.saveSha256=sha(encode(m));
    }
  };
}

export function reportPilot(mode,traces){
  const hero=mode.identity.generals.at(-1),versionKey=hero.versionKey;
  const games=traces.map(t=>{
    const r=records.get(t);
    assert.ok(r?.result);
    assert.equal(r.moves,t.moves.length);
    return {...r,traceSha256:sha(JSON.stringify(t)+"\n")};
  });
  const root="docs/tasks/hero-bundles/integration/";
  const review=JSON.parse(readFileSync(root+versionKey+".json","utf8"));
  assert.equal(review.versionKey,versionKey);
  assert.equal(review.mode,mode.id);
  assert.equal(review.acceptance.displayName,hero.name);
  assert.equal(review.acceptance.identityFaction,hero.faction);
  assert.ok(review.acceptance.sourceModes.includes("身份"));
  for(const entry of review.acceptance.subtitles){
    const [source,kind,id,branch]=entry.address.split("/");
    if(kind!=="skill")continue;
    const skill=review.acceptance.skills[id];
    assert.equal(source,skill.source??"printed");
    assert.ok([...skill.branches,...skill.unobserved].includes(branch),entry.address);
  }
  assert.deepEqual(review.skills.map(id=>versionKey+"/"+id),hero.skills);
  assert.equal(games.reduce((n,g)=>n+g.moves,0),review.verification.moves);
  assert.ok(games.some(g=>g.resumeAt),versionKey+" lacks an in-game restore");
  const events=games.flatMap(g=>g.events);
  const branches=[...review.skills,...review.derived??[]].map(id=>{
    const seen=events.filter(e=>e.skill===id);
    const query=games.some(g=>g.silentQuery?.skill===id);
    assert.ok(seen.length||query,versionKey+"/"+id+" missing live trigger");
    const source=review.acceptance.skills[id].source??"printed";
    assert.ok(seen.every(e=>e.source===source));
    const actual=[...new Set(seen.map(e=>e.branch))].sort();
    const expected=review.acceptance.skills[id].branches;
    assert.deepEqual(actual,expected);
    for(const branch of actual)assert.ok(review.acceptance.subtitles.some(s=>
      s.address===source+"/skill/"+id+"/"+branch),"No candidate subtitle for "+versionKey+"/"+id+"/"+branch);
    return {id,actual,count:seen.length,silentQuery:query};
  });
  const report={versionKey,displayName:hero.name,faction:hero.faction,mode:mode.id,
    commit:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),
    lean:"accepted",restore:"equal",branches,games,source:review.source,verification:review.verification,
    missingClips:events.filter(e=>e.clip==="missing").length,
    playback:"unverified",accepted:false,review:review.acceptance};
  const out=".nsh/ci/reports/hero-pilots";
  mkdirSync(out,{recursive:true});
  writeFileSync(out+"/"+versionKey+".json",JSON.stringify(report,null,2)+"\n");
  console.log(versionKey,games.length,"games,",events.length,"public skill events,",report.missingClips,"missing clips");
}
