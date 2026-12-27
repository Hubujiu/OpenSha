// Bounded real-match exploration for an actually suspended Shenduan card.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {chooseBotAction,newMatch,perspective,submit,restore,encode,checkState} from "../engine/index.ts";
import {command,project,certify,supplyUse,supplyTargetsMatch} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
const candidate="31ab24bdf821793fc44c4b56759669fdca729547",version="msgs-2731-classic",mode=pilotIdentity(5,version);
assert.equal(execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),candidate);
const dir=".nsh/verify/h4b-han-pending";
mkdirSync(dir,{recursive:true});
const sha=v=>createHash("sha256").update(v).digest("hex");
const started=Date.now();
function decide(g,seed){
  const v=perspective(g,g.prompt.actor),i=v.candidates.findIndex(h=>h.versionKey===version);
  if(g.draft&&i>=0)return v.actions[i];
  if(v.prompt?.kind==="pick"&&/^(慎断|勇略)/.test(v.prompt.title)){
    // Choose a public legal option, never inspect opponents' hidden cards.
    return v.actions[(seed-1)%Math.max(1,v.actions.length-1)];
  }
  return chooseBotAction(v);
}
let explored=0,found=false;
for(let seed=1;seed<=15&&!found;seed++){
  let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]},witness=null,clear=null,negative=0;
  while(m.state.prompt&&trace.moves.length<700){
    const before=project(m.state),a=decide(m.state,seed),c=command(a),q=m.state.prompt;
    m=submit(m,a);checkState(m.state);const next=project(m.state);
    trace.moves.push({action:c,next});
    if(!witness&&next.pilot.hanSupplies.length&&supplyUse(before,c,next.transfers)){
      const card=before.pilot.supplyCard-1,target=before.pilot.supplyTargets[c.choice];
      assert.deepEqual(next.pilot.hanSupplies.find(r=>r.card===card),{card,target});
      assert.ok(next.resolving.includes(card));assert.ok(supplyTargetsMatch(before,next,c));
      const saved=encode(m);assert.equal(encode(restore(mode,saved)),saved);
      const wrong=before.people.findIndex((p,i)=>i!==target&&i!==before.actor&&p.life===0);
      assert.ok(wrong>=0);
      for(const [name,mutate] of [
        ["wrong-suspended-target",t=>{t.pilot.hanSupplies.find(r=>r.card===card).target=wrong}],
        ["removed-suspended-target",t=>{t.pilot.hanSupplies=t.pilot.hanSupplies.filter(r=>r.card!==card)}],
      ]){
        const bad=structuredClone(next);mutate(bad);
        assert.equal(supplyTargetsMatch(before,bad,c),false);
        assert.throws(()=>certify(before,bad,c),name);negative++;
        const prefix=structuredClone(trace);prefix.moves.at(-1).next=bad;
        writeFileSync(dir+"/seed-"+seed+"-"+name+".ndjson",JSON.stringify(prefix)+"\n");
      }
      witness={revision:next.revision,card,target,prompt:next.prompt,menuPrompt:q.title,saveSHA:sha(saved),actualPrompt:m.state.prompt?.kind};
    }
    if(witness&&!clear&&!next.pilot.hanSupplies.some(r=>r.card===witness.card)&&!next.resolving.includes(witness.card)){
      assert.ok(next.people[witness.target].delays.includes(witness.card)||next.discard.includes(witness.card),
        "cleared card must have reached its exact target or discard");
      const saved=encode(m);assert.equal(encode(restore(mode,saved)),saved);
      clear={revision:next.revision,destination:next.people[witness.target].delays.includes(witness.card)?"target-delay":"discard",saveSHA:sha(saved)};
    }
  }
  explored++;
  console.log(JSON.stringify({seed,steps:trace.moves.length,result:m.state.result,actualSuspension:Boolean(witness),cleared:Boolean(clear)}));
  if(!witness||!clear||!m.state.result)continue;
  const save=encode(m),raw=JSON.stringify(trace)+"\n";assert.equal(encode(restore(mode,save)),save);
  assert.equal(negative,2);
  const report={candidate,seed,steps:trace.moves.length,result:m.state.result,witness,clear,hostRejectedMutations:negative,saveSHA:sha(save),traceSHA:sha(raw),lean:"not-run"};
  writeFileSync(dir+"/seed-"+seed+".ndjson",raw);writeFileSync(dir+"/summary.json",JSON.stringify(report,null,2)+"\n");
  console.log(JSON.stringify(report));found=true;
}
console.log(JSON.stringify({candidate,explored,seedLimit:15,movesPerSeedLimit:700,found,hostMilliseconds:Date.now()-started,lean:"not-run"}));
