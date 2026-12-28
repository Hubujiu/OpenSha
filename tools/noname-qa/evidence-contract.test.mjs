// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import {joinHistorical,checkDifferentialStructure,sha256} from "./evidence-contract.mjs";
const [C,L,D]=[process.env.CATALOG,process.env.LOWERING,process.env.DIFFERENTIAL].map(p=>fs.readFileSync(p));
const pins={catalog:sha256(C),lowering:sha256(L),differential:sha256(D)};
const pack=x=>Buffer.from(JSON.stringify(x));
const mutate=(raw,fn)=>{const x=JSON.parse(raw);fn(x);return pack(x);};
const same=(c,l,d,p=pins)=>joinHistorical(c,l,d,p);
test("actual historical native pair resolves canonical source/property/IR without claiming upstream execution",()=>{
 const x=same(C,L,D);assert.equal(x.rows.length,2);assert.equal(x.fullHistoricalMoves,444);
 assert.equal(x.historicalForks,26);assert.ok(x.rows.every(r=>!r.productionEligible&&!r.actualUpstreamRun));assert.equal(x.productionEligible,false);
});
test("incorrect external digest cannot pass",()=>assert.throws(()=>same(C,L,D,{...pins,lowering:"0".repeat(64)}),/immutable bytes/));
for(const [name,change] of [
 ["wrong exact property",x=>{x.compiled[0].binding.sourceSha256="0".repeat(64);x.compiled[0].ir.sourceSha256="0".repeat(64)}],
 ["wrong owner",x=>{x.compiled[0].binding.characterId="huangyueying"}],
 ["wrong source blob",x=>{x.compiled[0].binding.sourceBlob="0".repeat(40)}],
 ["IR mutated",x=>{x.compiled[0].ir.effect=[]}],
 ["native pack diverged",x=>{x.nativePackHash="0".repeat(64)}],
 ["duplicate source result",x=>x.compiled.push(x.compiled[0])],
 ["self-declared production candidate",x=>{x.compiled[0].ir.productionEligible=true}],
 ["empty approvals",x=>{x.compiled=[]}]
])test(name,()=>{const l=mutate(L,change);assert.throws(()=>same(C,l,D,{...pins,lowering:sha256(l)}));});
test("missing actual full match evidence blocked",()=>{const d=mutate(D,x=>{x.rows=x.rows.filter(r=>r.source!=="biyue")});assert.throws(()=>same(C,L,d,{...pins,differential:sha256(d)}));});
test("historical result cannot re-label as actual upstream runtime",()=>{const d=mutate(D,x=>{x.scope="actual upstream execution"});assert.throws(()=>same(C,L,d,{...pins,differential:sha256(d)}));});
const cat=JSON.parse(C),h=cat.characters.find(x=>x.key==="standard/diaochan"),def=h.labels.find(x=>x.id==="biyue").definitions[0],z="0".repeat(64);
const scope={schema:"opensha-noname-differential-scope/1",hero:h.key,skill:"biyue",mode:"identity",required:[{id:"yes",expect:"accepted",inputSha256:z},{id:"forged",expect:"rejected",inputSha256:z}]};
const r={schema:"opensha-noname-differential-receipt/1",hero:h.key,skill:"biyue",mode:"identity",source:{commit:cat.stats.commit,tree:cat.stats.tree,hero:h.key,skill:"biyue",blob:def.blob,propertySha256:def.propertySha256},sourceRuntime:{kind:"historical-native",runSha256:z},targetRuntime:{kind:"actual-opensha-runtime",runSha256:z},targetTree:"0".repeat(40),irSha256:z,testKind:"synthetic",synthetic:true,cases:[]};
const S=pack(scope),R=pack(r),future=(s,t)=>checkDifferentialStructure(C,s,t,{catalog:pins.catalog,scope:sha256(s),receipt:sha256(t)});
test("actual upstream execution required, current historical-only receipt cannot satisfy",()=>assert.throws(()=>future(S,R),/actual-noname-runtime/));
test("synthetic absent actual trace cannot satisfy",()=>{const q=mutate(R,x=>{x.sourceRuntime.kind="actual-noname-runtime"});assert.throws(()=>future(S,q),/actual-runtime/);});
test("wrong canonical source exact property rejected",()=>{const q=mutate(R,x=>{x.source.propertySha256=z});assert.throws(()=>future(S,q));});
test("ranked requires exact separately approved eligibility",()=>{const s=mutate(S,x=>{x.mode="ranked"}),q=mutate(R,x=>{x.mode="ranked"});assert.throws(()=>future(s,q));});
