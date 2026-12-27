// Pass the trusted #24 exports explicitly. This keeps the independent branch
// runnable without attaching any public queue or importing a missing registry.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createGame} from "../engine/game.ts";
import {laboratory} from "../standard/lab.ts";
import {perspective} from "../engine/view.ts";
import {h1Trials,recordSkill} from "../engine/abilities/h1-04.ts";

export function checkH1Pilot({heroRegistry,skillKey,publicVoiceEvents,heroVoiceQueue,voiceCatalog}){
  const rows=h1Trials.map(t=>JSON.parse(readFileSync(new URL(
    "../docs/tasks/hero-bundles/deliveries/"+t.versionKey.replace(/-classic$/,"")+".json",import.meta.url))));
  const registry=heroRegistry(rows);
  const catalog=voiceCatalog(rows.flatMap(r=>r.voice.filter(v=>v.audio)));
  const g=createGame(laboratory(["张飞","黄盖","赵云"]),41);
  let addresses=0,origins=0;
  for(const r of rows){
    assert.equal(registry.get(r.versionKey).name,r.name);
    for(const {skillId} of r.skills)assert.equal(skillKey(r.versionKey,skillId),r.versionKey+"/"+skillId);
    for(const v of r.voice){
      const a=v.address,matchId="h1-fixture";
      let e={matchId,seq:5,committed:true,visibility:"public",address:a};
      if(a.kind==="skill"){
        assert.ok(recordSkill(g,0,r.versionKey,a.skillId,a.branchId));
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
  assert.deepEqual([addresses,origins],[27,12]);
  return {addresses,origins};
}
