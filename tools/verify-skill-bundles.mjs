// Run after tools/verify.mjs. Exercise the existing Lean checker without
// changing its imports, generated files or shared verification fixtures.
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {identitySkillBundles,skillKey} from "../engine/abilities/skill-bundles.ts";
import {actOn,askOwner,definePack} from "../engine/ruleset/pack.ts";
import {command,project} from "../engine/kernel.ts";
import {act,chooseBotAction,createGame,perspective} from "../engine/index.ts";
import {identity} from "../standard/identity.ts";

process.chdir(fileURLToPath(new URL("../",import.meta.url)));
const versionKey="msgs-1379-classic",skillId="trial_gain",id=82001;
const rulePack=definePack([{id,title:"试策",point:"prepare",requireAll:[{isTurn:{who:"owner"}}],
  bindTo:{skill:{name:skillKey(versionKey,skillId)}},
  body:askOwner(actOn({draw:{who:"owner",n:1}}))}]);
const registry=new Map([[versionKey,{versionKey,legacyName:"大乔"}]]);
const compiled=identitySkillBundles(registry,[{versionKey,skillIds:[skillId]}],[{versionKey,rulePack}]);
const base=identity(5),seed=1;
let g=createGame({...base,rulePack:compiled.rulePack},seed);
const trace={initial:project(g),moves:[]};
let answered=false;
while(g.prompt && trace.moves.length<5000){
  const v=perspective(g,g.prompt.actor);
  const answer=v.prompt?.kind==="pick" && g.journal.at(-1)?.step?.label?.automatic?.note?.entered?.key.id===id;
  const action=g.draft || answer?v.actions[0]:chooseBotAction(v);
  const before=g;
  g=act(g,action);
  if(answer){
    assert.equal(action.type,"choose");
    assert.equal(g.journal[0].step.label.answer.key.id,id);
    assert.equal(g.journal[1].step.label.automatic.note.execute.effect.draw.n,1);
    assert.ok(g.players[action.actor].hand.length>before.players[action.actor].hand.length);
    answered=true;
  }
  trace.moves.push({action:command(action),next:project(g)});
}
assert.ok(g.result && answered);
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
function verify(name){
  const path=".nsh/verify/bundle-"+name+".trace.ndjson";
  writeFileSync(path,JSON.stringify(trace)+"\n");
  const r=spawnSync(runner,["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.signal,null);
  return r;
}
const valid=verify("valid");
assert.equal(valid.status,0,valid.stderr);
console.log(valid.stdout.trim());
const move=trace.moves.find(m=>m.next.journal.some(e=>e.step?.label?.automatic?.note?.entered?.key.id===id));
const entry=move.next.journal.find(e=>e.step?.label?.automatic?.note?.entered?.key.id===id);
entry.step.label.automatic.note.entered.key.id++;
const invalid=verify("invalid");
assert.notEqual(invalid.status,0);
assert.match(invalid.stderr,/extension journal does not match/);
console.log("Lean rejected substituted listener:",invalid.stderr.trim());
