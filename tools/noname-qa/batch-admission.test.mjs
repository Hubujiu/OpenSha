// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {batchReadiness} from "./batch-admission.mjs";
import {sha256} from "./evidence-contract.mjs";
const keys=["catalog","registry","corpus","media","historical","lowering"];
const inputs=Object.fromEntries(keys.map(k=>[k,fs.readFileSync(process.env[k.toUpperCase()])]));
const pins=Object.fromEntries(keys.map(k=>[k,sha256(inputs[k])]));
const clean=batchReadiness(inputs,pins);
const mutate=(key,fn)=>{const copy=JSON.parse(inputs[key]);fn(copy);return Buffer.from(JSON.stringify(copy));};
const tamper=(key,fn)=>{const raw=mutate(key,fn);return batchReadiness({...inputs,[key]:raw},{...pins,[key]:sha256(raw)});};
test("actual six-way input census retains complete canonical population; syntax alone never promotes",()=>{
 const s=clean.summary;assert.equal(s.heroes,2589);assert.equal(s.registryExact,2589);assert.equal(s.topExact,6223);assert.equal(s.nested,3644);
 assert.equal(s.topSyntax,23);assert.equal(s.nestedSyntax,7);assert.equal(s.anySyntaxHeroes,15);assert.equal(s.allPrintedSyntaxHeroes,1);assert.deepEqual(s.allPrintedSyntaxKeys,["sp/yuejin"]);
 const y=clean.rows.find(r=>r.hero==="sp/yuejin");assert.equal(y.allPrintedSyntax,true);assert.equal(y.programReady,false);assert.equal(y.wholeHeroAccepted,false);
 for(const row of clean.rows)assert.ok(!row.programReady&&!row.wholeHeroAccepted&&!row.actualPlayback&&!row.rightsApproved);
 assert.equal(s.actualCurrentIRNativeProof,0);assert.equal(s.actualSourceRuntimeDifferential,0);
});
test("historical two native /0 rows not equivalent to current /2 IR and no actual upstream runtime",()=>{const s=clean.summary;assert.equal(s.historicalNativeRows,2);assert.equal(s.nativeSchemaMismatch,2);assert.equal(s.nativeHashMismatch,2);});
test("actual nested collisions preserved individually and blocked",()=>{const a=clean.summary.qualifiedCollisions;assert.deepEqual(a.map(x=>x.qualified),["tw/twgongsun_shadow","tw/twgongsun_shadow2"]);for(const r of a){assert.equal(r.definitions.length,2);assert.equal(new Set(r.definitions.map(x=>x.source.sha256)).size,2);assert.ok(r.definitions.some(x=>x.parent===null)&&r.definitions.some(x=>x.parent==="tw/twgongsun")&&r.definitions.every(x=>!x.syntaxAccepted));}});
test("static voice candidates, user statement and actual playback remain distinct",()=>{const s=clean.summary;assert.equal(s.staticMediaRows,10924);assert.equal(s.staticCompleteVoice,1563);assert.equal(s.actualPlayback,0);assert.equal(s.wholeHeroAccepted,0);});
test("wrong external pin rejected",()=>assert.throws(()=>batchReadiness(inputs,{...pins,corpus:"0".repeat(64)}),/byte mismatch/));
test("independent source property mismatch rejected despite candidate self-repin",()=>assert.throws(()=>tamper("corpus",x=>{x.nodes.find(n=>n.qualified==="sp/xiaoguo").source.sha256="0".repeat(64);}),/property mismatch/));
test("IR /1 cannot impersonate /2",()=>assert.throws(()=>tamper("corpus",x=>{x.nodes.find(n=>n.qualified==="sp/xiaoguo").ir.schema="opensha.skill-ir/1";})));
test("dropped colliding nested definition rejected",()=>assert.throws(()=>tamper("corpus",x=>{const n=x.nodes.findIndex(n=>n.qualified==="tw/twgongsun_shadow"&&n.parent!==null);x.nodes.splice(n,1);x.nested--;}),/nested nodes retained/));
test("wrong nested parent rejected",()=>assert.throws(()=>tamper("corpus",x=>{x.nodes.find(n=>n.qualified==="tw/twgongsun_shadow"&&n.parent!==null).parent="tw/twgongsun_shadow";}),/nested count/));
test("ambiguous qualified collision cannot be promoted",()=>assert.throws(()=>tamper("corpus",x=>{x.nodes.find(n=>n.qualified==="tw/twgongsun_shadow"&&n.parent!==null).syntaxAccepted=true;}),/ambiguous qualified/));
test("duplicate nested receipt rejected",()=>assert.throws(()=>tamper("corpus",x=>{x.nodes.push(x.nodes.find(n=>n.qualified==="tw/twgongsun_shadow"&&n.parent!==null));}),/duplicate key/));
test("wrong registry blob rejected",()=>assert.throws(()=>tamper("registry",x=>{x.characters[0].source.blob="0".repeat(40);})));
test("registry cannot self-admit any hero",()=>assert.throws(()=>tamper("registry",x=>{x.characters[0].playability="enabled";})));
test("wrong hero voice blob blocked",()=>assert.throws(()=>tamper("media",x=>{x.rows[0].characterSource.blob="0".repeat(40);})));
test("static route cannot self-declare playback",()=>assert.throws(()=>tamper("media",x=>{x.rows[0].actualPlayback=true;})));
test("missing actual printed voice row visible as failure",()=>assert.throws(()=>tamper("media",x=>{const n=x.rows.findIndex(r=>r.kind==="skill"&&r.skillClass==="printed");x.rows.splice(n,1);}),/missing printed voice row/));
test("historical native evidence cannot self-declare actual upstream",()=>assert.throws(()=>tamper("historical",x=>{x.rows[0].actualUpstreamRun=true;})));
test("even re-pinning both history and lowering, changing /0 to /2 is rejected",()=>{
 const lower=mutate("lowering",x=>{x.compiled[0].ir.schema="opensha.skill-ir/2"}),history=mutate("historical",x=>{x.pins.lowering=sha256(lower)});
 assert.throws(()=>batchReadiness({...inputs,lowering:lower,historical:history},{...pins,lowering:sha256(lower),historical:sha256(history)}),/\/0 only/);
});
