import assert from "node:assert/strict";
import test from "node:test";
import {currentInventory,readReference,reference} from "./reference.mjs";

const map=await currentInventory(), draft=reference(map);
const item=id=>draft.skills.find(s=>s.id===id);
const phases=r=>r.context.flatMap(e=>(e.branches??[]).map(([,field,value])=>field+"."+value)).sort();

test("the 136 product bindings use owner and runtime identity, including legacy and acquired skills",()=>{
  assert.deepEqual(draft.totals,{
    skills:136,rules:142,programs:139,atoms:292,offline:23,offlineRules:25,offlineAtoms:27,
    runtimeKeys:278,effects:149,shapes:312,branches:335,
    assessments:{bounded:117,unresolved:12,narrower:3,different:1},
  });
  assert.equal(draft.skills.filter(s=>s.scope==="initial").length,133);
  assert.equal(draft.skills.filter(s=>s.scope==="derived"&&s.assessment===null).length,3);
  assert.equal(item("lijian").assessment,"different");
  assert.equal(item("mashu").skillKey,"msgs-363-classic/sk-365");
  assert.deepEqual(item("mashu").rules.map(r=>r.id),[8]);
  assert.equal(draft.labRules.find(r=>r.id===104).key,"马术");
  assert.equal(item("msgs-1541-classic/sk-1539").runtimeKey,"msgs-1541-classic/sk-1539");
  assert(draft.offline.some(s=>s.skillKey==="msgs-2206-classic/sk-2209"&&s.name==="马术"));
  assert(draft.offline.every(s=>!s.id&&s.rules.every(r=>r.programKind&&!r.dispatcher)));
});

test("program 1000004 has distinct grant and preparation paths",()=>{
  const source=item("msgs-263-classic/sk-265").rules[0];
  const grant=item("msgs-263-classic/sk-273").rules[0];
  assert.equal(source.id,1000004);
  assert.equal(source.id,grant.id);
  assert.equal(source.key,grant.requiresSpent);
  assert.deepEqual(phases(source),["stage.prepare","stage.reward"]);
  assert.deepEqual(phases(grant),["stage.grant"]);
  assert.equal(grant.dispatcher.function,"activeField");
  assert(grant.continuations.some(c=>c.function==="useGrant"));
  assert(!source.atoms.some(a=>a.atom==="health.damage"));
  assert.deepEqual(grant.atoms.find(a=>a.atom==="health.damage").effects,["damage"]);
  assert.deepEqual(item("msgs-3120-classic/sk-3123").rules[0].scope.hostEffects,["take"]);
  assert.equal(item("msgs-3004-classic/sk-3007").rules[0].point,"equipmentExit");
});

test("the runtime delta is exactly the isolated pool and four split keys",()=>{
  assert.deepEqual(draft.runtime.duplicates,{
    激将:["jijiang","rejijiang"],观星:["guanxing","reguanxing"],
    集智:["jizhi","rejizhi"],英姿:["yingzi","reyingzi"],
  });
  assert.equal(draft.runtime.shared.length,278);
  assert.equal(draft.runtime.mainOnly.length,12);
  assert.deepEqual(draft.runtime.mainOnly,map.skills.filter(s=>s.pool==="isolated").map(s=>s.runtimeKey).sort());
  assert.deepEqual(draft.runtime.referenceOnly,[]);
  assert.equal(draft.effects.shared.length,110);
  assert.equal(draft.effects.mainOnly.length,48);
  assert.equal(draft.effects.referenceOnly.length,39);
  assert(draft.effects.mainOnly.includes("cohortAmbush"));
  assert(draft.effects.referenceOnly.includes("field"));
});

test("reject a namesake substitution or a branch not present in the cited shape",()=>{
  const swapped=readReference();
  swapped.skills.find(s=>s.id==="mashu").id="msgs-1541-classic/sk-1539";
  assert.throws(()=>reference(map,swapped),/Duplicate reference identity/);
  const changed=readReference();
  const rule=changed.skills.find(s=>s.id==="msgs-263-classic/sk-273").rules[0];
  rule.context[0].branches[0][2]="prepare";
  assert.throws(()=>reference(map,changed),/msgs-263-classic\/sk-273/);
});
