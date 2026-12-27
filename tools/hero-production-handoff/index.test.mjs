import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {handoff} from "./index.mjs";
const manifest=JSON.parse(readFileSync(new URL("./h4b-03.json",import.meta.url),"utf8"));
const root=process.env.OPEN_SHA_HANDOFF_ROOT??fileURLToPath(new URL("../../",import.meta.url));
const run=()=>handoff(root,structuredClone(manifest));
test("three real pinned production candidates; no formal or shared acceptance",()=>{
 const r=run();assert.equal(r.formalComplete,0);assert.equal(r.rows.length,3);assert(r.rows.every(x=>x.accepted===false&&x.targetModes.enabled.length===0));
 assert.equal(r.rows[0].replay.kind,"producer-report-only");assert.equal(r.rows[0].followup.fullRecheckRequired,true);
 assert.equal(r.rows[1].replay.moves,1102);assert.equal(r.rows[2].replay.moves,873);
 assert(r.rows.every(x=>x.reportedStatus.includes("独立31版")));
});
test("wrong pinned source digest fails closed",()=>{const m=structuredClone(manifest);m.rows[1].patchSha256="0".repeat(64);assert.throws(()=>handoff(root,m),/sha mismatch/);});
test("wrong replay evidence digest fails closed",()=>{const m=structuredClone(manifest);m.rows[2].replaySha256="0".repeat(64);assert.throws(()=>handoff(root,m),/sha mismatch/);});
test("duplicate version rejected",()=>{const m=structuredClone(manifest);m.rows.push(m.rows[0]);assert.throws(()=>handoff(root,m));});
test("narrow provenance records do not grant permission",()=>{const m=structuredClone(manifest);m.rows[0].test="tests/foreign.test.ts";assert.throws(()=>handoff(root,m));const raw=JSON.stringify(run());assert(!raw.includes("audioSha256")&&!raw.includes("reviewerId")&&!raw.includes("privateEvidence"));});
