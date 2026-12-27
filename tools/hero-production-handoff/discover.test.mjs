import test from "node:test";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
import {discoverPatches,discoverSlice,object} from "./discover.mjs";
const root=process.env.OPEN_SHA_HANDOFF_ROOT??fileURLToPath(new URL("../../",import.meta.url));
const ref61="65f039742f8de9929302607dd711c85a4a1025d7",ref68="8f5aaa04243b0adf2a0984d76c307d5eb45b95cb";
const report61="docs/tasks/hero-bundles/H4-02B.md",report68="docs/tasks/hero-bundles/Qingjian-compulsory.md";
const patches=["cao-ren","cao-chun","hao-zhao"].map(k=>"docs/tasks/hero-bundles/patches/H4B-"+k+"-f54ab7f.patch");
function alter(path,fn){return (root,ref,p)=>{const o=object(root,ref,p);return p===path?{...o,body:Buffer.from(fn(o.body.toString()))}:o;};}
test("real #61 automatically discovers all three independent candidates, not PR CI",()=>{
 const r=discoverPatches(root,ref61,report61);
 assert.equal(r.formalComplete,0);assert.equal(r.pending.length,0);assert.equal(r.rows.length,3);
 assert(r.rows.every(x=>!x.accepted&&x.replay.kind==="producer-report-only"&&x.reportedEvidence.length>0));
 assert.deepEqual(r.rows.map(x=>x.reportedTree),["ef7b6b46ca8c4153cb1d6eef1414cf75aaf37e46","45a66c6b7fa037ec41a7992fc71f8e9cc9f0363d","9f9c5c452d6fd7efac56d7afcb2373061b7f3c00"]);
 assert.equal(r.rows[2].sourceStatus,"待复核");assert.match(r.rows[2].disposition,/hold-source-unverified/);assert.equal(r.rows[2].reproduce.replays.length,2);
 assert(!JSON.stringify(r).includes("603/603"));
});
test("duplicate exact candidate blocks that version only",()=>{
 const r=discoverPatches(root,ref61,report61,{patchFiles:[...patches,patches[0]]});
 assert.equal(r.rows.length,2);assert.equal(r.pending[0].versionKey,"msgs-1990-classic");assert.match(r.pending[0].reason,/multiple exact candidate/);
});
test("missing or wrong report SHA blocks only its patch",()=>{
 const actual="94dd46086f0cc1426f8e670642cd8f56efa8cf958c369ee45f9653c189873d32";
 for(const replacement of ["unknown","0".repeat(64)]){
  const r=discoverPatches(root,ref61,report61,{read:alter(report61,s=>s.replace(actual,replacement))});
  assert.equal(r.rows.length,2);assert.equal(r.pending[0].versionKey,"msgs-1990-classic");assert.match(r.pending[0].reason,/SHA256/);
 }
});
test("absent version patch is held without guessed name",()=>{
 const r=discoverPatches(root,ref61,report61,{patchFiles:patches.slice(1)});
 assert.equal(r.rows.length,2);assert.equal(r.pending[0].versionKey,"msgs-1990-classic");assert.match(r.pending[0].reason,/no exact candidate/);
});
test("real #68 direct candidate exact tree/parent, 727 moves, 7 negatives, slice only",()=>{
 const r=discoverSlice(root,ref68,report68);assert.equal(r.pending.length,0);assert.equal(r.formalComplete,0);assert.equal(r.rows.length,1);
 const x=r.rows[0];assert.equal(x.versionKey,"msgs-13676-classic");assert.deepEqual(x.skills,[{skillId:"sk-13704"}]);assert.equal(x.candidateTree,"143711a7376a9c84f857479c7cd495d1a840f366");assert.equal(x.candidateCommit,ref68);assert.equal(x.replay.moves,727);assert.equal(x.replay.matches,4);assert.equal(x.replay.negativeCases,7);assert.equal(x.accepted,false);assert.match(x.disposition,/slice/);
});
test("direct slice wrong parent and forged replay count are held",()=>{
 const badParent=discoverSlice(root,ref68,report68,{read:alter(report68,s=>s.replace("a869c8c4a4686a2a5f13f607f5e65cc2cb94a317","f54ab7f22095e202186cf877ebbf372ea124af37"))});assert.equal(badParent.rows.length,0);assert.match(badParent.pending[0].reason,/parent/);
 const badReplay=discoverSlice(root,ref68,report68,{read:alter(report68.replace(/\.md$/,"-evidence.json"),s=>{const j=JSON.parse(s);j.results[0].steps++;return JSON.stringify(j);})});assert.equal(badReplay.rows.length,0);assert.match(badReplay.pending[0].reason,/invalid replay evidence/);
});
