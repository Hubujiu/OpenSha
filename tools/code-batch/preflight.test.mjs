import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {planBatch,readOnlyGit} from "./preflight.mjs";

const load=name=>JSON.parse(readFileSync(new URL("fixtures/"+name+".json",import.meta.url),"utf8"));
const source=readOnlyGit(process.env.OPEN_SHA_BATCH_REPO??".");
// All memoized items are immutable Git object IDs and exact path lookups.
const git=Object.fromEntries(Object.entries(source).map(([name,fn])=>{
  const cache=new Map();
  return [name,(...args)=>{const k=JSON.stringify(args);if(!cache.has(k))cache.set(k,fn(...args));return cache.get(k)}];
}));
const positive=load("historical-chain"),hold=load("mixed-hold");

test("real exact Sun Liu → Cao Xiu → Chen history preserves independent evidence and final gate",()=>{
  const p=planBatch(positive,git);
  assert.deepEqual(p.holds,[]);assert.equal(p.readyForHumanBatchReview,true);
  assert.equal(p.finalAcceptance,false);assert.equal(p.automaticMerge,false);
  assert.deepEqual(p.rows.map(r=>r.receipt.pr),["122","124","127"]);
  assert.equal(p.rows[0].drivers[0].binding.source,"engine/abilities/msgs-1532.ts");
  assert.deepEqual(p.rows.map(r=>r.observed.pilotKeys.added.map(x=>x.key)),[["sunLiuAudit"],["caoXiuAudit"],["chenAudit"]]);
  assert.deepEqual(p.rows.map(r=>r.observed.statusCodes.added.map(x=>x.value)),[[9],[],[8]]);
  assert.deepEqual(p.rows.map(r=>r.observed.rankedNegativeLabels.added.length),[11,13,13]);
  assert.deepEqual(p.preservation.violations,[]);
  assert.equal(p.preservation.sourceOnly,true);
  assert.ok(p.sharedFileReview.some(x=>x.key==="formal/OpenSha/Roster.lean"));
  assert.ok(p.sharedFileReview.some(x=>x.key==="formal/OpenSha/State.lean"));
  assert.equal(p.dependencyUnion.defaultAffected.filter(s=>s.startsWith("OpenSha.")).length,30);
  assert.ok(p.requiredFinalGate.allPriorAndNewActualPerHeroDrivers&&p.requiredFinalGate.allNegativeLabels&&p.requiredFinalGate.exactCumulativeTree);
  assert.equal(p.requiredFinalGate.standard,"node tools/ci.mjs code proof");
  assert.equal(p.requiredFinalGate.runOnceOnFinalHead,true);
});
test("real verified identity50 and two verified partial same-page branches still must hold",()=>{
  const p=planBatch(hold,git);
  assert.equal(p.readyForHumanBatchReview,false);
  assert.equal(p.automaticMerge,false);assert.equal(p.finalAcceptance,false);
  assert.ok(p.holds.includes("collision:versions"));
  assert.ok(p.holds.includes("collision:pages"));
  assert.ok(p.holds.includes("siblings:shared-files-manual-integration"));
  assert.equal(p.rows[0].receipt.pr,"138");
  assert.ok(p.rows.every(r=>r.hold.includes("receipt:scope-not-historical-ranked")));
  assert.ok(p.rows.every(r=>r.hold.includes("scope:identity/partial/other-not-rank-batch")));
  assert.ok(p.rows.every(r=>r.hold.includes("ancestry:not-direct-expected-parent")));
  assert.ok(p.manualMergePaths.includes("formal/OpenSha/State.lean"));
});
test("actual earlier Yang candidate not blessed by the later exact identity50 attestation",()=>{
  const a=structuredClone(hold);
  a.candidates[0].head="38994ad9eeb2adb6474df4bfae62e5bcb0f20364";
  a.candidates[0].tree="87025b1f300c71a1771ecbdd8f5907073c0ecee7";
  const p=planBatch(a,git);
  assert.equal(p.readyForHumanBatchReview,false);
  assert.equal(p.rows[0].receipt,null);
  assert.ok(p.rows[0].hold.includes("receipt:missing-or-ambiguous-exact-source"));
});
test("wrong tree or registry blob cannot masquerade as exact input",()=>{
  const a=structuredClone(positive);a.candidates[0].tree="0".repeat(40);
  assert.throws(()=>planBatch(a,git),/tree mismatch/);
  const b=structuredClone(positive);b.registry.blob="0".repeat(40);
  assert.throws(()=>planBatch(b,git),/registry ref\/blob mismatch/);
});
test("sibling claim for same real sequential source requires explicit manual conflict review",()=>{
  const a=structuredClone(positive);a.topology="siblings";const p=planBatch(a,git);
  assert.equal(p.readyForHumanBatchReview,false);
  assert.ok(p.holds.includes("siblings:shared-files-manual-integration"));
  assert.ok(p.manualMergePaths.includes("formal/OpenSha/Roster.lean"));
});
test("version/page duplication and wrong claimed revision hold despite real receipt",()=>{
  const a=structuredClone(positive);a.candidates[1].versionKey=a.candidates[0].versionKey;a.candidates[1].revision=123;
  const p=planBatch(a,git);assert.equal(p.readyForHumanBatchReview,false);
  assert.ok(p.holds.includes("collision:versions")&&p.holds.includes("collision:pages"));
  assert.ok(p.rows[1].hold.includes("ranked:revision-not-bound"));
});
test("missing driver and missing literal negative cannot be passed by attestation",()=>{
  const a=structuredClone(positive);a.candidates[1].drivers=["tools/non-existent.mjs"];
  a.candidates[1].negativeLabels.push("fabricated assertion");
  const p=planBatch(a,git);assert.equal(p.readyForHumanBatchReview,false);
  assert.ok(p.rows[1].hold.includes("driver:missing-or-not-exact-version"));
  assert.ok(p.rows[1].hold.includes("negative:label-not-found"));
  assert.ok(p.preservation.violations.some(x=>x.endsWith("fabricated assertion")));
});
test("actual indirect descriptor must use exact direct import and named version binding",()=>{
  const a=structuredClone(positive);a.candidates[0].bindings[0].exportName="incorrectExport";
  const p=planBatch(a,git);assert.equal(p.readyForHumanBatchReview,false);
  assert.ok(p.rows[0].hold.includes("driver:missing-or-not-exact-version"));
});
test("synthetic status-number reuse on immutable snapshot is detected, not real Git evidence",()=>{
  const h=positive.candidates[2].head;
  const mocked={...git,read:(s,p)=>{
    const t=git.read(s,p);
    return s===h&&p==="engine/status.ts"?t.replace("chenFlip:8","chenFlip:9"):t;
  }};
  const p=planBatch(positive,mocked);
  assert.equal(p.readyForHumanBatchReview,false);
  assert.ok(p.holds.includes("collision:statusNumbers"));
  assert.deepEqual(p.collisions.statusNumbers.map(x=>x.key),["9"]);
});
test("synthetic missing real checkout object is fail closed, not old proof reuse",()=>{
  const checkout="b4f67435a43133335d7e262a6351df81e92b26e0";
  const mocked={...git,commit:s=>{if(s===checkout)throw Error("missing object");return git.commit(s)}};
  const p=planBatch(positive,mocked);
  assert.equal(p.readyForHumanBatchReview,false);
  assert.ok(p.rows[0].hold.includes("receipt:actual-checkout-object-unavailable"));
});
test("limit batch to two or three explicit candidates and exact digests",()=>{
  const a=structuredClone(positive);a.candidates.push(a.candidates[0]);
  assert.throws(()=>planBatch(a,git),/exactly two or three/);
  const b=structuredClone(positive);b.base="main";
  assert.throws(()=>planBatch(b,git),/fixed common base/);
});
