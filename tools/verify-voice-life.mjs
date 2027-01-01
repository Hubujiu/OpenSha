import {wangJun} from "../tests/set-trials.ts";
import {test} from "node:test";
import assert from "node:assert/strict";
import {newMatch,submit,perspective,encode,restore,legalActions} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {pilotDecision} from "../tests/hero-pilot.ts";
import {sun,sunMode,sunDecision} from "../tests/sun-pilot.ts";
import {pilotSpeech} from "../ui/hero-voice.ts";

// Real accepted identity moves, deterministic seed already in #24's capture.
// No recording is opened: actual route metadata and save exclusion are separate from audio acceptance.
test("committed full identity game routes opening, death and final result without replay",()=>{
  let openings=0,deaths=0,results=0;
  for(const [mode,seed] of [[pilotIdentity(5,wangJun.versionKey),0],[pilotIdentity(7,wangJun.versionKey),4]]){
  let m=newMatch(mode,seed);
  for(let i=0;i<500 && m.state.result===null;i++){
    const before=m.state.sequence,wasDraft=!!m.state.draft;
    const next=submit(m,pilotDecision(m.state));
    for(const event of next.state.events.filter(e=>e.seq>before)){
      if(event.type!=="selected" && event.type!=="death" && event.type!=="result")continue;
      if(event.type==="selected" && next.state.draft){
        assert.equal(event.voiceOrigins,undefined);continue;
      }
      const origins=event.voiceOrigins??[];
      if(event.type==="selected" && wasDraft && !next.state.draft){
        assert.equal(origins.length>0,true);openings++;
      }
      if(event.type==="death" && origins.length)deaths++;
      if(event.type==="result" && origins.length)results++;
      for(const o of origins){
        const q=pilotSpeech();q.reset("identity-test",before);
        const v=perspective(next.state,o.actor),accepted=q.observe(v,before);
        const hit=accepted.find(a=>a.seq===event.seq);
        assert.partialDeepStrictEqual(hit?.address,{kind:o.kind,versionKey:o.versionKey,sourceId:"hero",branchId:"base"});
        assert.equal(hit?.available,false);assert.equal(q.take(),undefined);
        q.reset("restored",next.state.sequence);
        assert.deepEqual(q.observe(v,next.state.sequence),[]);
      }
    }
    m=next;
  }
  assert.equal(m.state.result!==null,true);
  const saved=restore(mode,encode(m));
  const q=pilotSpeech();q.reset("restored-final",saved.state.sequence);
  assert.deepEqual(q.observe(perspective(saved.state,0),saved.state.sequence),[]);
  }
  assert.equal(openings,2);assert.equal(deaths>0,true);assert.equal(results,2);
});

test("actual I Sun derived event routes only after public awakening and accepted release",()=>{
  let m=newMatch(sunMode,1);
  while(m.state.revision<140)m=submit(m,sunDecision(m.state));
  const before=m.state.sequence,actions=legalActions(m.state);
  const decline=submit(m,actions[1]),accepted=submit(restore(sunMode,encode(m)),actions[0]);
  const asset={address:{kind:"skill",versionKey:sun,sourceId:"derived",skillId:"sk-3007",branchId:"base"},
    approved:true,audio:"test-only-unplayed.wav",subtitle:"test only",take:1};
  const q=pilotSpeech([asset]);q.reset("Sun-test",before);
  assert.deepEqual(q.observe(perspective(decline.state,0),before).filter(a=>a.address.kind==="skill"&&a.address.skillId==="sk-3007"),[]);
  assert.equal(q.take(),undefined);
  q.reset("Sun-accepted",before);
  const hits=q.observe(perspective(accepted.state,0),before);
  assert.equal(hits.filter(a=>a.available).length,1);
  assert.partialDeepStrictEqual(q.take()?.address,asset.address);
  q.reset("restored",accepted.state.sequence);
  assert.deepEqual(q.observe(perspective(restore(sunMode,encode(accepted)).state,0),accepted.state.sequence),[]);
});
