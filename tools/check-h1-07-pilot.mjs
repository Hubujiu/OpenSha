// Pass the trusted #24 exports explicitly. This keeps the independent branch
// runnable without attaching any public queue or importing a missing registry.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {run07,replay07} from "../standard/h1-07.ts";
import {perspective} from "../engine/view.ts";
import {h1Trials} from "../engine/abilities/h1-07.ts";

export function checkH1Pilot07({heroRegistry,skillKey,publicVoiceEvents,heroVoiceQueue,voiceCatalog}){
  const rows=h1Trials.map(t=>JSON.parse(readFileSync(new URL(
    "../docs/tasks/hero-bundles/deliveries/"+t.versionKey.replace(/-classic$/,"")+".json",import.meta.url))));
  const registry=heroRegistry(rows);
  const catalog=voiceCatalog(rows.flatMap(r=>r.voice.filter(v=>v.audio)));
  let addresses=0,liveEvents=0;
  for(const r of rows){
    assert.equal(registry.get(r.versionKey).name,r.name);
    for(const {skillId} of r.skills)assert.equal(skillKey(r.versionKey,skillId),r.versionKey+"/"+skillId);
    // Only exercise current target candidates. Activity evidence remains archived.
    if(r.targetModes.identity==="listed")for(const faction of r.initialFactions){
      const spec={matchId:"h1-fixture",seed:41,versionKey:r.versionKey,mode:r.mode,stage:r.stage,revision:r.revision,faction};
      const actor=faction==="群"?1:0;
      const commands=[{actor,cursor:0,skillId:"sk-16950",choice:0}];
      const {game,checkpoints}=run07(spec,commands);
      const replay=replay07(spec,commands,checkpoints);
      const visible=g=>publicVoiceEvents(spec.matchId,perspective(g,2).events).filter(e=>e.address);
      const events=visible(game);
      assert.deepEqual(events,visible(replay));
      assert.equal(events.length,1);
      const expected=r.voice.find(v=>v.address.branchId===(actor?"yang":"yin"));
      assert.deepEqual(events[0].address,expected.address);
      assert.equal(catalog(events[0]),undefined);
      liveEvents++;
    }
    // The following transport fixtures also exercise reserved, silent origins.
    for(const v of r.voice){
      const a=v.address,matchId="h1-fixture";
      let e={matchId,seq:5,committed:true,visibility:"public",address:a};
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
  assert.deepEqual(addresses,24);
  assert.equal(liveEvents,2);
  return {addresses,liveEvents};
}
