import {expect,test} from "nsh/test";
import {newMatch,submit,perspective,encode,restore,legalActions} from "../engine/index.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {pilotDecision} from "./hero-pilot.ts";
import {sun,sunMode,sunDecision} from "./sun-pilot.ts";
import {pilotSpeech} from "../ui/hero-voice.ts";

// Real accepted identity moves, deterministic seed already in #24's capture.
// No recording is opened: actual route metadata and save exclusion are separate from audio acceptance.
test("committed full identity game routes opening, death and final result without replay",()=>{
  let openings=0,deaths=0,results=0;
  for(const [mode,seed] of [[pilotIdentity(),0],[pilotIdentity(7),4]] as const){
  let m=newMatch(mode,seed);
  for(let i=0;i<500 && m.state.result===null;i++){
    const before=m.state.sequence,wasDraft=!!m.state.draft;
    const next=submit(m,pilotDecision(m.state));
    for(const event of next.state.events.filter(e=>e.seq>before)){
      if(event.type!=="selected" && event.type!=="death" && event.type!=="result")continue;
      if(event.type==="selected" && next.state.draft){
        expect(event.voiceOrigins).toBe(undefined);continue;
      }
      const origins=event.voiceOrigins??[];
      if(event.type==="selected" && wasDraft && !next.state.draft){
        expect(origins.length>0).toBe(true);openings++;
      }
      if(event.type==="death" && origins.length)deaths++;
      if(event.type==="result" && origins.length)results++;
      for(const o of origins){
        const q=pilotSpeech();q.reset("identity-test",before);
        const v=perspective(next.state,o.actor),accepted=q.observe(v,before);
        const hit=accepted.find(a=>a.seq===event.seq);
        expect(hit?.address).toMatchObject({kind:o.kind,versionKey:o.versionKey,sourceId:"hero",branchId:"base"});
        expect(hit?.available).toBe(false);expect(q.take()).toBe(undefined);
        q.reset("restored",next.state.sequence);
        expect(q.observe(v,next.state.sequence)).toEqual([]);
      }
    }
    m=next;
  }
  expect(m.state.result!==null).toBe(true);
  const saved=restore(mode,encode(m));
  const q=pilotSpeech();q.reset("restored-final",saved.state.sequence);
  expect(q.observe(perspective(saved.state,0),saved.state.sequence)).toEqual([]);
  }
  expect(openings).toBe(2);expect(deaths>0).toBe(true);expect(results).toBe(2);
});

test("actual I Sun derived event routes only after public awakening and accepted release",()=>{
  let m=newMatch(sunMode,1);
  while(m.state.revision<140)m=submit(m,sunDecision(m.state));
  const before=m.state.sequence,actions=legalActions(m.state);
  const decline=submit(m,actions[1]),accepted=submit(restore(sunMode,encode(m)),actions[0]);
  const asset={address:{kind:"skill" as const,versionKey:sun,sourceId:"derived",skillId:"sk-3007",branchId:"base"},
    approved:true,audio:"test-only-unplayed.wav",subtitle:"test only",take:1};
  const q=pilotSpeech([asset]);q.reset("Sun-test",before);
  expect(q.observe(perspective(decline.state,0),before).filter(a=>a.address.kind==="skill"&&a.address.skillId==="sk-3007")).toEqual([]);
  expect(q.take()).toBe(undefined);
  q.reset("Sun-accepted",before);
  const hits=q.observe(perspective(accepted.state,0),before);
  expect(hits.filter(a=>a.available).length).toBe(1);
  expect(q.take()?.address).toMatchObject(asset.address);
  q.reset("restored",accepted.state.sequence);
  expect(q.observe(perspective(restore(sunMode,encode(accepted)).state,0),accepted.state.sequence)).toEqual([]);
});
