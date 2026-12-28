// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {attachClosure} from "./closure-join.mjs";
import {sha256} from "./evidence-contract.mjs";
const keys=["batch","catalog","registry","registryCanonical","corpus","closure"],inputs=Object.fromEntries(keys.map(k=>[k,fs.readFileSync(process.env[k.toUpperCase()])])),pins=Object.fromEntries(keys.map(k=>[k,sha256(inputs[k])]));
const clean=attachClosure(inputs,pins);
const mutate=(key,change)=>{const x=JSON.parse(inputs[key]);change(x);const raw=Buffer.from(JSON.stringify(x));return attachClosure({...inputs,[key]:raw},{...pins,[key]:sha256(raw)});};
test("actual corrected closure exact all compiler and core sources; zero acceptance",()=>{const s=clean.summary;assert.equal(s.exactCompilerNodes,9867);assert.equal(s.closureNodes,9936);assert.equal(s.coreExtra,69);assert.equal(s.coreTop,57);assert.equal(s.coreNested,12);assert.equal(s.rootedPrintedAssignments,5291);assert.equal(s.programReady,0);assert.equal(s.wholeHeroAccepted,0);assert.deepEqual(s.states,{held:1101,"enumerated-not-proven":1488});assert.ok(clean.rows.every(r=>!r.programReady&&!r.wholeHeroAccepted));});
test("both actual ambiguous runtime IDs and held hero preserved",()=>{assert.deepEqual(clean.summary.collisions.map(c=>c.qualified),["tw/twgongsun_shadow","tw/twgongsun_shadow2"]);assert.equal(clean.rows.find(r=>r.hero==="tw/tw_yangyi").closureState,"held");});
test("wrong external closure bytes",()=>assert.throws(()=>attachClosure(inputs,{...pins,closure:"0".repeat(64)}),/exact byte mismatch/));
test("wrong registry generation pin",()=>assert.throws(()=>mutate("closure",x=>{x.registrySha256="0".repeat(64)}),/canonical-only/));
test("old omitted numeric nested node cannot pass",()=>assert.throws(()=>mutate("closure",x=>{x.nodes.splice(x.nodes.findIndex(n=>n.qualified==="diy/jugong_1"),1);}),/compiler node missing/));
test("same-name wrong parent cannot pass",()=>assert.throws(()=>mutate("closure",x=>{const n=x.nodes.find(n=>n.qualified==="tw/twgongsun_shadow"&&n.parent);n.parent=x.nodes.find(q=>q.qualified==="tw/twgongsun_shadow"&&!q.parent).key;}),/compiler node missing/));
test("same-name ambiguous reference falsely narrowed to one resolved cannot pass",()=>assert.throws(()=>mutate("closure",x=>{const e=x.nodes.flatMap(n=>n.references).find(r=>r.state==="ambiguous"&&r.target==="twgongsun_shadow2");e.candidates=e.candidates.slice(0,1);e.state="resolved";}),/ambiguity candidates/));
test("foreign closure root candidate fails exact canonical source",()=>assert.throws(()=>mutate("closure",x=>{x.characters[0].roots[0].candidates=[x.nodes.find(n=>n.qualified==="tw/twgongsun").key]})));
test("incorrect source property rejected",()=>assert.throws(()=>mutate("closure",x=>{x.nodes.find(n=>n.qualified==="sp/xiaoguo").source.propertySha256="0".repeat(64);}),/compiler node missing/));
test("closure enumeration cannot claim whole acceptance",()=>assert.throws(()=>mutate("closure",x=>{x.characters[0].playability="enabled";})));
