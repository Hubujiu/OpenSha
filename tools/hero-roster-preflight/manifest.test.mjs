import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {fileURLToPath} from "node:url";
import {gitRead,roster,refs} from "./index.mjs";
import {parseManifest,checkManifest,runManifest} from "./manifest.mjs";
const root=fileURLToPath(new URL("../../",import.meta.url));
const raw=readFileSync(new URL("./manifests/i37-zhen-chun.json",import.meta.url));
const trusted="cb736bab8f76962f2f6ff6fad3badf499fe8af6e5215edd35145ca8446bad4bc";
const hash=b=>createHash("sha256").update(b).digest("hex"),bytes=m=>Buffer.from(JSON.stringify(m,null,2)+"\n");
const base=p=>gitRead(root,refs.positive,p),head=p=>gitRead(root,refs.chun,p);
const has=(r,c)=>assert.ok(r.errors.some(e=>e.code===c),JSON.stringify(r.errors));
function mutate(fn){const m=JSON.parse(raw);fn(m);return bytes(m);}
test("independently pinned manifest loads exact real 39 and producer patch source",()=>{
 const r=runManifest(root,raw,trusted,refs.chun,refs.chun);
 assert.equal(r.passed,true,JSON.stringify(r.errors));assert.equal(r.baselineRows,37);assert.equal(r.expectedRows,39);
 assert.equal(r.manifestSha256,trusted);assert.equal(r.producerBindings.length,2);assert.equal(r.producerBindings[1].observedBlob,"abba7b68f5dcdf5d5ada5705cd6a7cd1b39c9590");
 console.log(JSON.stringify({case:"manifest-39-real",report:r}));
});
test("same predicate supports separately explicit 38 test manifest without new condition",()=>{
 const m=JSON.parse(raw);m.scope="i37-zhen";m.candidate={commit:refs.zhen,tree:"8b4e432feb1acb3a5b9a525905e4cd69e0abe0de"};m.append.pop();
 const fixtureOnly=bytes(m); // explicit test fixture, not production approval
 const r=runManifest(root,fixtureOnly,hash(fixtureOnly),refs.zhen,refs.zhen);assert.equal(r.passed,true,JSON.stringify(r.errors));assert.equal(r.expectedRows,38);
 console.log(JSON.stringify({case:"manifest-38-test-control",report:r}));
});
test("trusted byte digest, closed field schema, symbol/duplicate rejection",()=>{
 assert.throws(()=>parseManifest(raw,"0".repeat(64)),/trusted SHA256/);
 assert.throws(()=>parseManifest(Buffer.concat([raw,Buffer.from(" ")]),trusted),/trusted SHA256/);
 for(const change of [
  m=>{m.unapproved=true},
  m=>{m.append[1].profile.hero="bad;evil()"},
  m=>{m.append[1].row.name=m.append[0].row.name;m.append[1].row.skills=[m.append[0].row.name+"/sk-2476"]},
  m=>{m.baseline.profiles.pop()},
  m=>{m.append[1].source.patch.path="../../private"},
 ]){const b=mutate(change);assert.throws(()=>parseManifest(b,hash(b)));}
 assert.throws(()=>runManifest(root,raw,trusted,refs.zhen),/candidate head/);
 let wrongTree=mutate(m=>{m.baseline.tree="0".repeat(40)});assert.throws(()=>runManifest(root,wrongTree,hash(wrongTree),refs.chun),/baseline tree/);
});
test("manifest predicate retains old rows, exact second append, immutable binding and checkout",()=>{
 const gen="engine/generated.ts";function changedRows(fn){return p=>{const s=head(p);if(p!==gen)return s;const rows=roster(s);return s.replace("export const pilotRoster = "+JSON.stringify(rows)+" as const;","export const pilotRoster = "+JSON.stringify(fn(rows))+" as const;");};}
 let r=checkManifest(raw,trusted,base,changedRows(rows=>{const a=structuredClone(rows);a[36].hp=5;return a;}));assert.equal(r.passed,false);has(r,"old37-roster-prefix-changed");
 r=checkManifest(raw,trusted,base,changedRows(rows=>[...rows.slice(0,37),rows[38],rows[37]]));assert.equal(r.passed,false);has(r,"wrong-append-scope");
 let falseRev=mutate(m=>{m.append[1].revision=0+38254});r=checkManifest(falseRev,hash(falseRev),base,head);assert.equal(r.passed,false);has(r,"binding-profile-data-mismatch");
 const mismatch=runManifest(root,raw,trusted,refs.chun,refs.positive);assert.equal(mismatch.passed,false);has(mismatch,"checkout-head-tree-mismatch");
});

const haoRaw=readFileSync(new URL("./manifests/i39-hao.json",import.meta.url));
const haoTrusted="ea6a6d19b000484d0b44148ec0f8c7dbc2bb1399e920fbab58848f629613c3a8",haoHead="ed33f9a02985b8fd9f8f367cba17908419ca9a66";
const verified39=p=>gitRead(root,refs.chun,p),hao=p=>gitRead(root,haoHead,p);
test("actual verified39 to 40 manifest, exact corrected-source flag with independent #83 binding",()=>{
 const r=runManifest(root,haoRaw,haoTrusted,haoHead,haoHead);
 assert.equal(r.passed,true,JSON.stringify(r.errors));assert.equal(r.baselineRows,39);assert.equal(r.expectedRows,40);
 assert.equal(r.git.headTree,"76dc45fd6fb8cf72dee2ce5f2ec5486128ee7086");assert.deepEqual(r.producerBindings,[{commit:"0051be7c7342ab0c98e7828a51e6d1b7b0715f54",path:"engine/abilities/h4b-hao-binding.ts",expectedBlob:"9ecdf87441b28c51473f4f7aff38c035d2c06285",observedBlob:"9ecdf87441b28c51473f4f7aff38c035d2c06285"}]);
 console.log(JSON.stringify({case:"manifest-40-real",report:r}));
});
test("source flag cannot be false, hidden, or generalized to arbitrary extra fields",()=>{
 let m=JSON.parse(haoRaw);m.append[0].sourceVerified=false;let b=bytes(m);assert.throws(()=>parseManifest(b,hash(b)),/verified source literal/);
 delete m.append[0].sourceVerified;m.append[0].unapprovedFlag=true;b=bytes(m);assert.throws(()=>parseManifest(b,hash(b)),/append fields/);
 delete m.append[0].unapprovedFlag;b=bytes(m);let r=checkManifest(b,hash(b),verified39,hao);assert.equal(r.passed,false);has(r,"binding-profile-data-mismatch");
 assert.throws(()=>runManifest(root,raw,trusted,haoHead),/candidate head/);
});
test("40 manifest cannot change any old39 row or omit the single authorized append",()=>{
 const gen="engine/generated.ts",changed=p=>{const s=hao(p);if(p!==gen)return s;const rows=roster(s),a=structuredClone(rows);a[38].hp=3;return s.replace("export const pilotRoster = "+JSON.stringify(rows)+" as const;","export const pilotRoster = "+JSON.stringify(a)+" as const;");};
 let r=checkManifest(haoRaw,haoTrusted,verified39,changed);assert.equal(r.passed,false);has(r,"old37-roster-prefix-changed");
 r=checkManifest(haoRaw,haoTrusted,verified39,verified39);assert.equal(r.passed,false);has(r,"wrong-append-scope");
});
