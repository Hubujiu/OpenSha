import {yieldBetweenActions} from "./yield.ts";
import {expect,test} from "nsh/test";
import {encode,legalActions,newMatch,perspective,submit,trySubmit} from "../engine/index.ts";
import {authorize,command,project} from "../engine/kernel.ts";
import {definePack} from "../engine/ruleset/pack.ts";
import {grantKey,peiXiu} from "./set-trials.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {load,loadAsync} from "../standard/archive-session.ts";
import {publicVoiceEvents} from "../ui/hero-voice.ts";
import {atlasAt,atlasDecision,atlasStep} from "./atlas-pilot.ts";

test("[sk-4369] 行图 · equal ranks, second slash, cross-turn history and nonmultiple rejection",async()=>{
  const m=atlasAt(2,12),g=m.state,a=atlasDecision(g);
  expect(g.turn.attacks).toBe(1);
  expect(g.atlasRank).toBe(10);
  expect(a).toMatchObject({type:"play",card:21});
  const blocked={...g,atlasRank:3};
  expect(legalActions(blocked).some(b=>b.type==="play" && b.card===21)).toBe(false);
  expect(()=>authorize(project(blocked),command(a))).toThrow();
  const t=atlasStep(m).state;
  expect(t.turn.attacks).toBe(2);
  expect(t.events.filter(e=>e.seq>g.sequence).map(e=>e.type)).toEqual(["play","skill","draw","damage"]);
  expect(t.players[2].hand.length).toBe(g.players[2].hand.length);
  await yieldBetweenActions();
  const next=await loadAsync(encode(atlasAt(2,60)));
  expect(next.state.turn.number).toBe(6);
  expect(next.state.atlasRank).toBe(10);
  const done=atlasStep(next).state;
  expect(done.atlasRank).toBe(1);
  const cues=publicVoiceEvents("atlas",perspective(done,1).events);
  expect(cues.filter(e=>e.address?.kind==="skill" && e.address.skillId==="sk-4369").map(e=>e.address?.branchId)).toEqual(["both","divisor"]);
});

test("[sk-4369] 行图 · repeat wine bonus is spent once",()=>{
  const m=atlasAt(116,7);
  expect(m.state.turn.atlasWine).toBe(1);
  const t=atlasStep(load(encode(m))).state;
  expect(t.turn.atlasWine).toBe(0);
  expect(t.events.some(e=>e.seq>m.state.sequence && e.type==="damage" && e.amount===3)).toBe(true);
});

test("[sk-4368] 爵制 · private choices, cancellation, resume and repeated equipment payment",()=>{
  const m=atlasAt(1,17),g=m.state;
  expect(atlasDecision(g)).toMatchObject({type:"activate",name:grantKey});
  const opened=atlasStep(m),one=atlasStep(opened),other=perspective(one.state,1);
  expect(other.prompt).toMatchObject({kind:"pick",options:[]});
  expect(other.actions).toEqual([]);
  expect(other.events).toEqual(g.events);
  expect(trySubmit(one,atlasDecision(opened.state)).accepted).toBe(false);
  const cancel=submit(one,legalActions(one.state).at(-1)!).state;
  expect(cancel.players).toEqual(g.players);
  expect(cancel.rng).toBe(g.rng);
  expect(cancel.events).toEqual(g.events);
  expect(legalActions(cancel).some(a=>a.type==="activate" && a.name===grantKey)).toBe(true);
  const done=atlasStep(atlasStep(load(encode(one))));
  expect(done.state.players[0].hand).toEqual([105]);
  expect(done.state.drawPile).toEqual(g.drawPile.filter(i=>i!==105));
  const log=perspective(done.state,1).events.filter(e=>e.seq>g.sequence);
  expect(log.map(e=>e.type==="discard"?e.card:e.type)).toEqual(["skill",53,46]);
  expect(log[0]).toMatchObject({origin:{versionKey:peiXiu.versionKey,skillId:"sk-4368",branchId:"base"}});
  const twice=atlasStep(atlasStep(atlasStep(atlasStep(done)))).state;
  expect(twice.players[0].equipment).toEqual({});
  expect(twice.players[0].hand.map(i=>g.scenario.cards[i].rank)).toEqual([13]);
  expect(twice.atlasRank).toBe(g.atlasRank);
});

test("[sk-4368] 爵制 · physical payment gates block both menu and kernel",()=>{
  for(const point of ["@canPay","@discardable","@canDiscard"] as const){
    const mode=pilotIdentity(5,peiXiu.versionKey,definePack([{
      id:91000,point,title:"限制",bindTo:{skill:{name:grantKey}},replace:{fix:{n:0}},
    }]));
    let m=newMatch(mode,1);
    for(let i=0;i<5;i++)m=atlasStep(m);
    const g=m.state;
    expect(g.players[0].general?.versionKey).toBe(peiXiu.versionKey);
    expect(legalActions(g).some(a=>a.type==="activate" && a.name===grantKey)).toBe(false);
    expect(()=>authorize(project(g),command({type:"activate",name:grantKey,actor:0,at:5}))).toThrow();
  }
});

test("[sk-4369] 行图 · self-rescue and counter count as uses, unlike recast and ordinary responses",async()=>{
  // Keep every submitted move, yielding between batches within NSH's
  // two-second synchronous host call budget on Windows.
  async function advance(m:ReturnType<typeof atlasAt>,revision:number){
    while(m.state.revision<revision){
      m=atlasStep(m);
      if(m.state.revision%32===0)await new Promise<void>(resolve=>setTimeout(resolve,0));
    }
    return m;
  }
  const rescue=await advance(atlasAt(18,0),59);
  expect(rescue.state.players[3].life).toBe("dying");
  expect(rescue.state.atlasRank).toBe(1);
  const saved=atlasStep(rescue).state;
  expect(saved.players[3].life).toBe("alive");
  expect(saved.atlasRank).toBe(4);
  const counter=await advance(atlasAt(1,0),77);
  expect(counter.state.prompt?.kind).toBe("counter");
  expect(counter.state.atlasRank).toBe(5);
  expect(atlasStep(counter).state.atlasRank).toBe(13);
  let m=atlasAt(0,0);
  for(const [revision,kind] of [[116,"play"],[223,"duel"],[254,"evade"]] as const){
    m=await advance(m,revision);
    expect(m.state.prompt?.kind).toBe(kind);
    expect(atlasDecision(m.state).type).toBe(kind==="play"?"recast":"respond");
    expect(atlasStep(m).state.atlasRank).toBe(m.state.atlasRank);
  }
});
