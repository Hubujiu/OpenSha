// Metamorphic check on the full installed catalog. The second reducer is a
// fresh process. It sees alternate data bindings but the same engine code.
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {aliases,substitutions} from "./hero-renaming/rename.mjs";
import {play} from "./hero-renaming/play.mjs";

let plan;
const base=await play(heroes=>plan=aliases(heroes));
const path=fileURLToPath(new URL("./hero-renaming/play.mjs",import.meta.url));
const child=spawnSync(process.execPath,[path,"--isolated"],{input:JSON.stringify(plan),encoding:"utf8",
  timeout:180000,maxBuffer:16*1024*1024,windowsHide:true});
if(child.error)throw child.error;
assert.equal(child.status,0,child.stderr);
const next=JSON.parse(child.stdout);
const replace=substitutions(plan).apply;
assert.deepEqual(next.catalog,JSON.parse(replace(JSON.stringify(base.catalog))));
const skills=base.catalog.flatMap(h=>h.skills);
const programs=skills.flatMap(s=>s.programs);
for(const [i,h] of base.catalog.entries()){
  const row=next.catalog[i];
  assert.notEqual(row.owner,h.owner);
  assert.notEqual(row.name,h.name);
  for(const [j,skill] of h.skills.entries()){
    assert.notEqual(row.skills[j].key,skill.key);
    for(const [k,[kind,id]] of skill.programs.entries()){
      if(!["rule","library"].includes(kind))assert.notEqual(row.skills[j].programs[k][1],id);
    }
  }
}
assert.equal(base.runs.length,next.runs.length);
let moves=0,legal=0;
for(const [i,{seed,choices,checkpoints,moves:n}] of base.runs.entries()){
  const run=next.runs[i];
  assert.equal(run.seed,seed);
  for(const [revision,hash] of checkpoints.entries())
    assert.equal(run.checkpoints[revision],hash,"Different decision or next frame at seed "+seed+" revision "+revision);
  assert.equal(run.checkpoints.length,checkpoints.length);
  assert.equal(run.choices,choices);
  assert.equal(run.moves,n);
  moves+=n;
  legal+=choices;
}
console.log("RENAMED_HEROES "+JSON.stringify({versions:base.catalog.length,
  bindings:skills.length,programs:programs.length,v3:plan.ids.length,inputs:next.changed.length,
  games:base.runs.length,restores:base.runs.length,moves,legal,mismatches:0}));
