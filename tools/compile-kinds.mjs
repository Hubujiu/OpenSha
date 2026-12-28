import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {heroCatalog} from "../content/hero-catalog.ts";
import {skillIntercepts} from "../content/skill-intercepts.ts";
import {retainedSkills} from "../content/skill-kinds.ts";

// Reconcile the reviewed list with material that is actually present.
// This report never changes the roster or admits newly collected rules.
const materials=JSON.parse(readFileSync("content/skill-materials/skills.json","utf8"));
const reviewed=new Map(retainedSkills.map(([key,...meta])=>[key,meta]));
assert.equal(reviewed.size,retainedSkills.length);
const active=new Set();
let checked=0,observed=0;
for(const {versionKey,general} of heroCatalog)for(const key of general.skills){
  const pinned=reviewed.get(key),page=Number(versionKey.split("-")[1]);
  const id=key.startsWith(versionKey+"/sk-")?Number(key.split("/sk-")[1]):null;
  if(pinned){
    assert(!active.has(key),key);
    if(id)assert.equal(id,pinned[0],key);
    active.add(key);
  }
  const variants=materials.filter(r=>r.generalSource.pageId===page&&!r.historical&&r.version==="经典"&&
    (id?r.source.pageId===id:r.name===key));
  assert(variants.length<=1,"Ambiguous current rule "+key);
  const row=variants[0];
  if(!row)continue;
  observed++;
  const kind=row.types.find(k=>k==="锁定技"||k==="觉醒技");
  if(pinned||kind){
    assert.deepEqual(pinned,[row.source.pageId,row.source.revisionId,kind],"Review printed kind "+key);
    checked++;
  }
}
assert.equal(active.size,retainedSkills.length);
for(const a of skillIntercepts)if(a.timing==="distance")
  assert.equal(a.locked,reviewed.has(a.key),a.key);
const file="formal/OpenSha/SkillKinds.lean";
const content=`-- Generated from content/skill-kinds.ts by tools/compile-kinds.mjs.
import Std

namespace OpenSha.Roster

def compulsory : List String := [
  ${[...reviewed.keys()].map(key=>JSON.stringify(key)).join(",\n  ")}
]

theorem compulsory_unique : compulsory.Nodup := by decide

end OpenSha.Roster
`;
if(process.argv.includes("--write"))writeFileSync(file,content);
assert.equal(readFileSync(file,"utf8").replaceAll("\r\n","\n"),content,"Stale skill kind list");
console.log("Checked "+checked+" retained skill kinds in "+observed+" available current rules. "+
  (active.size-checked)+" retained entries await the material snapshot.");
