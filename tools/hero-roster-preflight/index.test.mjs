import assert from "node:assert/strict";
import {test} from "node:test";
import {fileURLToPath} from "node:url";
import {check,gitRead,refs,roster,run} from "./index.mjs";
const root=fileURLToPath(new URL("../../",import.meta.url));
const oldCheckout="da12554669dce4f44ea4fdb02e1fa0578bb57523";
const read=ref=>path=>gitRead(root,ref,path);
const baseline=read(refs.base),positive=read(refs.positive);
const has=(r,code)=>assert.ok(r.errors.some(e=>e.code===code),JSON.stringify(r.errors));
const mutate=(path,fn)=>p=>p===path?fn(positive(p)):positive(p);
function replace(s,a,b){assert.equal(s.split(a).length,2);return s.replace(a,b);}
function rewriteRows(s,fn){const old=roster(s),line="export const pilotRoster = "+JSON.stringify(old)+" as const;";return replace(s,line,"export const pilotRoster = "+JSON.stringify(fn(old))+" as const;");}
const gen="engine/generated.ts",registry="standard/hero-pilot.ts",fixture="tests/pilot-roster-contract.ts";
test("actual verified baseline fixed Git object passes narrow structure control",()=>{
 const result=run(root,refs.base,"baseline",refs.base);assert.equal(result.passed,true,JSON.stringify(result.errors));assert.equal(result.expectedRows,35);assert.equal(result.git.checkout.treeEqualsHead,true);
 console.log(JSON.stringify({case:"baseline",report:result}));
});
test("actual #81 failed candidate rejected before Lean, exact checkout identity included",()=>{
 const result=run(root,refs.failed,"mou",oldCheckout);assert.equal(result.passed,false);
 for(const path of ["tests/caoang-pilot.test.ts","tests/h110-cohort.test.ts","tests/qingjian-migration.test.ts","tests/zhou-classic-pilot.test.ts"])assert.ok(result.errors.some(e=>e.path===path&&e.code==="stale-total-35"),path);
 has(result,"stale-qingjian-tail");has(result,"old-h4-insertion");has(result,"active-order-changed");
 assert.equal(result.git.headTree,"0716629d0ede9dc926107d2cb7125ae71cfd02ed");assert.equal(result.git.checkout.treeEqualsHead,true);assert.equal(result.git.checkout.headAncestor,true);
 console.log(JSON.stringify({case:"actual-81-failure",report:result}));
});
test("actual #87 structure repair at fixed head passes (not full acceptance)",()=>{
 const result=run(root,refs.positive,"mou-ren",refs.positive);assert.equal(result.passed,true,JSON.stringify(result.errors));assert.equal(result.expectedRows,37);assert.equal(result.git.headTree,"b8c5382f6e11f7b07f268e74d8008a19086336df");
 console.log(JSON.stringify({case:"actual-87-structural-positive",report:result}));
});
test("old immutable configuration/order, exact append scope, duplicate guard",()=>{
 for(const [code,fn] of [
  ["old-roster-prefix-changed",rows=>{const v=structuredClone(rows);v[0].skills=[];return v;}],
  ["old-roster-prefix-changed",rows=>[rows[1],rows[0],...rows.slice(2)]],
  ["duplicate-generated-key",rows=>[...rows,rows.at(-1)]],
  ["wrong-append-scope",rows=>[...rows.slice(0,-1),{...rows.at(-1),skills:[]}]],
  ["wrong-append-scope",rows=>[...rows.slice(0,35),rows[36],rows[35]]],
 ]){
  const result=check(baseline,mutate(gen,s=>rewriteRows(s,fn)),"mou-ren");assert.equal(result.passed,false);has(result,code);
 }
 const wrongScope=check(baseline,positive,"mou");assert.equal(wrongScope.passed,false);has(wrongScope,"wrong-append-scope");
});
test("old runtime order plus exact declared scope, no alias or independent fixture tampering",()=>{
 for(const [path,fn,code] of [
  [registry,s=>replace(s,"const h4Heroes=[...first,...batch2];","const h4Heroes=[...first,...batch2,...appended];"),"old-h4-insertion"],
  [registry,s=>replace(s,"??h4Pilots.find(h=>h.versionKey===versionKey)","??h4Heroes.find(h=>h.versionKey===versionKey)"),"scope-profile-not-bound"],
  [fixture,s=>replace(s,'  "msgs-2828-classic",\n  "msgs-2762-classic",','  "msgs-2762-classic",\n  "msgs-2828-classic",'),"fixture-active-mismatch"],
  ["tests/qingjian-migration.test.ts",s=>replace(s,"  assertPilotRosterContract();","  expect(pilotRoster.at(-1)?.name).toBe(xia);"),"stale-qingjian-tail"],
  ["tests/caoang-pilot.test.ts",s=>replace(s,"  assertPilotRosterContract();","  expect(pilotRegistry.size).toBe(37);"),"stale-total-35"],
  ["engine/abilities/h4b-ren.ts",s=>replace(s,"revision:34822","revision:0"),"binding-bytes-changed"],
 ]){
  const result=check(baseline,mutate(path,fn),"mou-ren");assert.equal(result.passed,false);has(result,code);
 }
});
test("CI checkout differing from exact candidate head is fail closed",()=>{
 const result=run(root,refs.positive,"mou-ren",refs.base);assert.equal(result.passed,false);has(result,"checkout-head-tree-mismatch");assert.equal(result.git.checkout.treeEqualsHead,false);
});

const verified37=read(refs.positive),zhen38=read(refs.zhen);
const mutate38=(path,fn)=>p=>p===path?fn(zhen38(p)):zhen38(p);
test("actual 38-source positive is a single explicit append from verified37, not old35",()=>{
 const r=run(root,refs.zhen,"i37-zhen",refs.zhen);assert.equal(r.passed,true,JSON.stringify(r.errors));
 assert.equal(r.baselineRows,37);assert.equal(r.candidateRows,38);assert.equal(r.expectedRows,38);
 assert.equal(r.git.baseline,refs.positive);assert.equal(r.git.baselineTree,"b8c5382f6e11f7b07f268e74d8008a19086336df");
 assert.equal(r.git.headTree,"8b4e432feb1acb3a5b9a525905e4cd69e0abe0de");
 assert.deepEqual(r.producerBindings,[{commit:refs.zhenSource,path:"engine/abilities/h4b-zhen-binding.ts",expectedBlob:"2b3d04f9547528ca61da1f0cd3d4dcc65ce5431d",observedBlob:"2b3d04f9547528ca61da1f0cd3d4dcc65ce5431d"}]);
 console.log(JSON.stringify({case:"actual-38-structural-positive",report:r}));
});
test("explicit scope cannot be widened or confused with prior verified37",()=>{
 let r=check(baseline,zhen38,"mou-ren");assert.equal(r.passed,false);has(r,"wrong-append-scope");
 r=check(verified37,verified37,"i37-zhen");assert.equal(r.passed,false);has(r,"wrong-append-scope");
 assert.throws(()=>check(verified37,zhen38,"i37-any-unapproved"),/unknown exact scope/);
});
test("new scope cannot modify prior37 rows/order/Lean/source/fixture/tests",()=>{
 const ren=roster(verified37(gen)).at(-1);
 for(const [path,fn,code] of [
  [gen,s=>rewriteRows(s,rows=>{const v=structuredClone(rows);v[36].skills=[];return v;}),"old37-roster-prefix-changed"],
  [gen,s=>rewriteRows(s,rows=>[...rows.slice(0,35),rows[36],rows[35],rows[37]]),"old37-roster-prefix-changed"],
  [gen,s=>rewriteRows(s,rows=>[...rows,rows.at(-1)]),"duplicate-generated-key"],
  ["formal/OpenSha/Roster.lean",s=>replace(s,'⟨"msgs-1990-classic","魏","男",4,','⟨"msgs-1990-classic","魏","男",3,'),"lean-roster-not-append-only"],
  [registry,s=>replace(s,"{...renHero,skills:[renSkill]},{...zhenHero,skills:[luoSkill,qingguoSkill]}","{...zhenHero,skills:[luoSkill,qingguoSkill]},{...renHero,skills:[renSkill]}"),"registry37-not-append-only"],
  [fixture,s=>replace(s,"  "+JSON.stringify(ren)+",","  "+JSON.stringify({...ren,hp:3})+","),"fixture37-mismatch"],
  ["tests/h110-cohort.test.ts",s=>replace(s,"  expect(pilotKeys.slice(0,30).sort()).toEqual(originals);","  expect(true).toBe(true);"),"old37-test-changed"],
  ["engine/abilities/h4b-zhen-binding.ts",s=>replace(s,"revision:35521","revision:0"),"binding-bytes-changed"],
 ]){
  const r=check(verified37,mutate38(path,fn),"i37-zhen");assert.equal(r.passed,false);has(r,code);
 }
});

const chun39=read(refs.chun);
const mutate39=(path,fn)=>p=>p===path?fn(chun39(p)):chun39(p);
test("actual 39 cumulative source has exactly two approved ordered additions with independent source pins",()=>{
 const r=run(root,refs.chun,"i37-zhen-chun",refs.chun);assert.equal(r.passed,true,JSON.stringify(r.errors));
 assert.equal(r.baselineRows,37);assert.equal(r.candidateRows,39);assert.equal(r.expectedRows,39);
 assert.equal(r.git.headTree,"572dd5a682b19ed6a0d3914dc5a026bf2f865817");
 assert.equal(r.producerBindings.length,2);assert.equal(r.producerBindings[0].observedBlob,"2b3d04f9547528ca61da1f0cd3d4dcc65ce5431d");
 assert.deepEqual(r.producerBindings[1],{commit:refs.chunSource,path:"engine/abilities/h4b-chun-binding.ts",expectedBlob:"abba7b68f5dcdf5d5ada5705cd6a7cd1b39c9590",observedBlob:"abba7b68f5dcdf5d5ada5705cd6a7cd1b39c9590",sourcePatch:{path:"docs/tasks/hero-bundles/patches/H4B-cao-chun-f54ab7f.patch",sha256:"666343cc9fc97f492fad0c9b7f7e1571d87e2bb187c0f6e985dc22c04e8c50f3"}});
 console.log(JSON.stringify({case:"actual-39-structural-positive",report:r}));
});
test("39 requires both declared additions in order and immutable old37",()=>{
 for(const [p,fn,code] of [
 [gen,s=>rewriteRows(s,rows=>{const a=structuredClone(rows);a[35].hp=3;return a;}),"old37-roster-prefix-changed"],
 [gen,s=>rewriteRows(s,rows=>[...rows.slice(0,37),rows[38],rows[37]]),"wrong-append-scope"],
 [gen,s=>rewriteRows(s,rows=>[...rows.slice(0,38),{...rows[38],skills:["msgs-2475-classic/sk-0000"]}]),"wrong-append-scope"],
 ["engine/abilities/h4b-chun-binding.ts",s=>replace(s,"revision:38255","revision:0"),"binding-bytes-changed"],
 ]){const r=check(verified37,mutate39(p,fn),"i37-zhen-chun");assert.equal(r.passed,false);has(r,code);}
 const wrong=check(verified37,chun39,"i37-zhen");assert.equal(wrong.passed,false);has(wrong,"wrong-append-scope");
 const incomplete=check(verified37,zhen38,"i37-zhen-chun");assert.equal(incomplete.passed,false);has(incomplete,"wrong-append-scope");
});
