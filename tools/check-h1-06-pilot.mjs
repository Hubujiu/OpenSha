// Pass the trusted #24 exports explicitly. This keeps the independent branch
// runnable without attaching any public queue or importing a missing registry.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createGame} from "../engine/game.ts";
import {openGate,replayGate} from "../standard/h1-06.ts";
import {laboratory} from "../standard/lab.ts";
import {perspective} from "../engine/view.ts";
import {h1Trials,recordSkill,bindStage} from "../engine/abilities/h1-06.ts";

export function checkH1Pilot06({heroRegistry,skillKey,publicVoiceEvents,heroVoiceQueue,voiceCatalog}){
  const rows=h1Trials.map(t=>JSON.parse(readFileSync(new URL(
    "../docs/tasks/hero-bundles/deliveries/"+t.versionKey.replace(/-classic$/,"")+".json",import.meta.url))));
  const registry=heroRegistry(rows);
  const catalog=voiceCatalog(rows.flatMap(r=>r.voice.filter(v=>v.audio)));
  let addresses=0,origins=0,liveEvents=0;
  for(const r of rows){
    const g=createGame(laboratory(["张飞","黄盖","赵云"]),41);
    const b={matchId:"h1-fixture",scenarioRevision:"06",owner:0,cursor:0,versionKey:r.versionKey,revision:r.revision,mode:r.mode,stage:r.stage};
    assert.ok(bindStage(g,b));
    assert.equal(registry.get(r.versionKey).name,r.name);
    for(const {skillId} of r.skills)assert.equal(skillKey(r.versionKey,skillId),r.versionKey+"/"+skillId);
    // Exercise the actual choice + death scheduler first. A late spectator sees
    // only committed skill branches; replay yields the very same public IDs.
    const spec={...b,seed:41};
    const gate=openGate(spec),menu=gate.menuFor(0)??gate.menuFor(1);
    const decision={actor:menu.actor,skillId:menu.skillId,cursor:0,choice:menu.options[0]};
    const receipt=gate.submit(decision);
    const replay=replayGate(spec,decision,receipt.checkpoint,receipt.snapshot);
    const visible=game=>publicVoiceEvents(b.matchId,perspective(game,2).events).filter(e=>e.address);
    const events=visible(gate.game);
    assert.deepEqual(events,visible(replay.game));
    assert.deepEqual(events.map(e=>e.address.skillId),r.skills.slice(1).map(s=>s.skillId));
    for(const e of events){
      const a=e.address;
      assert.equal(a.versionKey,r.versionKey);
      assert.ok(r.voice.some(v=>v.address.skillId===a.skillId && v.address.branchId===a.branchId &&
        v.address.sourceId===a.sourceId && v.address.kind===a.kind));
      assert.equal(catalog(e),undefined);
      liveEvents++;
    }
    // The following transport fixtures also exercise reserved, silent origins.
    for(const v of r.voice){
      const a=v.address,matchId="h1-fixture";
      let e={matchId,seq:5,committed:true,visibility:"public",address:a};
      if(a.kind==="skill"){
        assert.ok(recordSkill(g,b,a.skillId,a.branchId));
        e=publicVoiceEvents(matchId,perspective(g,1).events).at(-1);
        assert.deepEqual(e.address,a);
        assert.equal(e.seq,g.sequence);
        origins++;
      }
      assert.equal(catalog(e),undefined);
      // A test-only in-memory ticket. No actual asset or approval is modified.
      const q=heroVoiceQueue([{...v,audio:"test-only",approved:true}]);
      q.reset(matchId,0);
      q.observe([{...e,visibility:"private"},{...e,seq:e.seq+1,address:{...a,sourceId:"equipment"}},
        {...e,seq:e.seq+2,committed:false}]);
      assert.equal(q.take(),undefined);
      q.reset(matchId,0);
      q.observe([e,e]);
      const ticket=q.take();
      assert.equal(ticket.clip.subtitle,v.subtitle);
      q.finish(ticket);
      assert.equal(q.take(),undefined);
      q.reset(matchId,e.seq);
      q.observe([e]);
      assert.equal(q.take(),undefined);
      q.setMuted(true);
      q.observe([{...e,seq:e.seq+1}]);
      q.setMuted(false);
      q.observe([{...e,seq:e.seq+1}]);
      assert.equal(q.take(),undefined);
      addresses++;
    }
  }
  assert.deepEqual([addresses,origins],[26,11]);
  assert.equal(liveEvents,6);
  return {addresses,origins,liveEvents};
}
