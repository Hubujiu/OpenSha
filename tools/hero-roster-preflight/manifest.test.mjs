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

const xiaRaw=readFileSync(new URL("./manifests/i40-mou-xia.json",import.meta.url));
const xiaTrusted="b669e5c5215faed03bd2c2d0593516eeba0b2e52d4770479cad81962279d4cd7",xiaHead="66483afd53f14998693e4fb0d88c675da39413c7";
const verified40=p=>gitRead(root,haoHead,p),xia=p=>gitRead(root,xiaHead,p);
test("actual verified40 to 41 exact alias, independent producer patch and explicit status extension",()=>{
 const r=runManifest(root,xiaRaw,xiaTrusted,xiaHead,xiaHead);
 assert.equal(r.passed,true,JSON.stringify(r.errors));assert.equal(r.baselineRows,40);assert.equal(r.expectedRows,41);
 assert.equal(r.git.headTree,"705aacf905a98bab856b63dcabe2ef19093f564d");
 assert.equal(r.producerBindings[0].observedBlob,"f006ebe91df8ed79a7a1845b9970ccef545dc712");
 assert.deepEqual(r.statusExtension.added,[{operation:"xiaFlip",code:5},{operation:"xiaRestore",code:6}]);
 console.log(JSON.stringify({case:"manifest-41-real",report:r}));
});
test("Mou Xia explicit alias and 5/6 contract cannot reuse old Ren4 or add arbitrary properties",()=>{
 let m=JSON.parse(xiaRaw);m.statusExtension.added[0].code=4;let b=bytes(m);assert.throws(()=>parseManifest(b,hash(b)),/new exact status codes/);
 m=JSON.parse(xiaRaw);delete m.statusExtension;b=bytes(m);assert.throws(()=>parseManifest(b,hash(b)),/explicit status extension/);
 m=JSON.parse(xiaRaw);m.append[0].profile.alias="arbitrary;bad";b=bytes(m);assert.throws(()=>parseManifest(b,hash(b)),/safe import alias/);
 m=JSON.parse(xiaRaw);m.append[0].profile.alias="wrongAlias";b=bytes(m);let r=checkManifest(b,hash(b),verified40,xia);assert.equal(r.passed,false);has(r,"registry37-not-append-only");
 const broken=p=>{let s=xia(p);return p==="engine/status.ts"?s.replace("jushou:4","jushou:5"):s;};
 r=checkManifest(xiaRaw,xiaTrusted,verified40,broken);assert.equal(r.passed,false);has(r,"status-extension-mismatch");
 const oldRen=p=>p==="tools/verify-h4b-ren.mjs"?xia(p)+"\n// drift":xia(p);
 r=checkManifest(xiaRaw,xiaTrusted,verified40,oldRen);assert.equal(r.passed,false);has(r,"status-extension-mismatch");
});

const repairedRaw=readFileSync(new URL("./manifests/i40-mou-xia-typecheck-fix.json",import.meta.url));
const repairedTrusted="e59a7b870a4ae0a9cf25b474044630f3c6b3ef041acea89d9090d04dc143e65f",repairedHead="a21ac40060d658e16c573fac8dbe2fbb87ddd7c7";
test("actual typecheck-repair tree keeps exact old4 rejection and all status evidence",()=>{
 const r=runManifest(root,repairedRaw,repairedTrusted,repairedHead,repairedHead);assert.equal(r.passed,true,JSON.stringify(r.errors));
 assert.equal(r.expectedRows,41);assert.equal(r.git.headTree,"5fd9672b3d32337c96bb2f4bb729160243bafde4");
 assert.equal(r.statusExtension.evidence.find(e=>e.path==="tests/h4b-xia.test.ts").blob,"bd7448435443cf87d41fd3af66e6cfb06bec84f6");
 console.log(JSON.stringify({case:"manifest-41-typecheck-fix-real",report:r}));
});

const h4aRaw=readFileSync(new URL("./manifests/i41-guo-cao-man.json",import.meta.url));
const h4aTrusted="aafbbf02bfa4a4c62f9c25e1be3baf6cc5e256be3156fc2a8f696b142597c354",h4aHead="51d3e6624b331b6d195935b35f23657c9b4cf69e";
const verified41=p=>gitRead(root,repairedHead,p),h4a=p=>gitRead(root,h4aHead,p);
test("actual verified41 to 44 explicit three independent binding source and reviewed status7",()=>{
 const r=runManifest(root,h4aRaw,h4aTrusted,h4aHead,h4aHead);
 assert.equal(r.passed,true,JSON.stringify(r.errors));
 assert.equal(r.baselineRows,41);assert.equal(r.expectedRows,44);
 assert.deepEqual(r.producerBindings.map(x=>x.observedBlob),["449a478bf2c73df90420e9a9b81dd6f4e2d3c883","5ee1d1828ddaa4d657f24592f8cbb32ce6cfac7c","79a6fddcd437ac0dcc66c6cf8efc42d343ed1a78"]);
 assert.deepEqual(r.statusExtension.added,[{operation:"manFlip",code:7}]);
 console.log(JSON.stringify({case:"manifest-44-real",report:r}));
});
test("44 rejects scope omissions, old status4/5/6 reuse and modification to exact old41",()=>{
 let m=JSON.parse(h4aRaw);m.statusExtension.added[0].code=5;let b=bytes(m);assert.throws(()=>parseManifest(b,hash(b)),/new exact status codes/);
 m=JSON.parse(h4aRaw);delete m.statusExtension;b=bytes(m);assert.throws(()=>parseManifest(b,hash(b)),/explicit status extension/);
 m=JSON.parse(h4aRaw);m.append.splice(1,1);b=bytes(m);assert.throws(()=>parseManifest(b,hash(b)),/reviewed exact scope file-start/);
 const omitted=p=>p==="engine/generated.ts"?h4a(p).replace(","+JSON.stringify(JSON.parse(h4aRaw).append[1].row),""):h4a(p);
 let r=checkManifest(h4aRaw,h4aTrusted,verified41,omitted);assert.equal(r.passed,false);has(r,"wrong-append-scope");
 const modifiedStatus=p=>p==="engine/status.ts"?h4a(p).replace("jushou:4","jushou:7"):h4a(p);
 r=checkManifest(h4aRaw,h4aTrusted,verified41,modifiedStatus);assert.equal(r.passed,false);has(r,"status-extension-mismatch");
 const oldDriver=p=>p==="tools/verify-h4b-xia.mjs"?h4a(p)+"\n// drift":h4a(p);
 r=checkManifest(h4aRaw,h4aTrusted,verified41,oldDriver);assert.equal(r.passed,false);has(r,"status-extension-mismatch");
 const gen="engine/generated.ts",wrongOld=p=>{const s=h4a(p);if(p!==gen)return s;const rows=roster(s),a=structuredClone(rows);a[40].hp=3;return s.replace("export const pilotRoster = "+JSON.stringify(rows)+" as const;","export const pilotRoster = "+JSON.stringify(a)+" as const;");};
 r=checkManifest(h4aRaw,h4aTrusted,verified41,wrongOld);assert.equal(r.passed,false);has(r,"old37-roster-prefix-changed");
});

test("44 registry exact declared file-start only; relocation not silently approved",()=>{
 let m=JSON.parse(h4aRaw);m.registryImportPlacement="arbitrary";let b=bytes(m);assert.throws(()=>parseManifest(b,hash(b)),/only exact explicit/);
 m=JSON.parse(h4aRaw);delete m.registryImportPlacement;b=bytes(m);let r=checkManifest(b,hash(b),verified41,h4a);assert.equal(r.passed,false);has(r,"registry37-not-append-only");
 const prev=p=>p==="standard/hero-pilot.ts"?h4a(p).replace('const h4Pilots=[...h4Heroes,...appended];','const h4Pilots=[...appended,...h4Heroes];'):h4a(p);
 r=checkManifest(h4aRaw,h4aTrusted,verified41,prev);assert.equal(r.passed,false);has(r,"registry37-not-append-only");
 const duplicate=p=>p==="standard/hero-pilot.ts"?h4a(p).split("\n")[0]+"\n"+h4a(p):h4a(p);
 r=checkManifest(h4aRaw,h4aTrusted,verified41,duplicate);assert.equal(r.passed,false);has(r,"registry37-not-append-only");
});

const xiuLouRaw=readFileSync(new URL("./manifests/i44-cao-xiu-lou.json",import.meta.url));
const xiuLouTrusted="797573846dfe31c50dc841ab695a63836c77cd89b527f8a5236b2eb0f8be01dd",xiuLouHead="994fb02d913a9f14b6fe6f8130e1e48f2869d825";
const verified44=p=>gitRead(root,h4aHead,p),xiuLou=p=>gitRead(root,xiuLouHead,p);
test("actual verified44 to 46 two explicit sources, exact prefix and retained 0..7 status",()=>{
 const r=runManifest(root,xiuLouRaw,xiuLouTrusted,xiuLouHead,xiuLouHead);
 assert.equal(r.passed,true,JSON.stringify(r.errors));assert.equal(r.baselineRows,44);assert.equal(r.expectedRows,46);
 assert.deepEqual(r.producerBindings.map(x=>x.observedBlob),["f85eef54958dbbc1dee8e71ed1e66240b1b6abbb","280a5cf1eb5a6f4c79f36b05f99d0d525244902b"]);
 assert.equal(r.retainedStatusEvidence.length,9);
 console.log(JSON.stringify({case:"manifest-46-real",report:r}));
});
test("46 rejects omitted scope, old44 mutation, duplicate imports and status source alteration",()=>{
 let m=JSON.parse(xiuLouRaw);m.append.pop();let b=bytes(m);assert.throws(()=>parseManifest(b,hash(b)),/reviewed exact scope file-start/);
 const gen="engine/generated.ts",wrongOld=p=>{const s=xiuLou(p);if(p!==gen)return s;const rows=roster(s),a=structuredClone(rows);a[43].hp=4;return s.replace("export const pilotRoster = "+JSON.stringify(rows)+" as const;","export const pilotRoster = "+JSON.stringify(a)+" as const;");};
 let r=checkManifest(xiuLouRaw,xiuLouTrusted,verified44,wrongOld);assert.equal(r.passed,false);has(r,"old37-roster-prefix-changed");
 const duplicate=p=>p==="standard/hero-pilot.ts"?xiuLou(p).split("\n")[0]+"\n"+xiuLou(p):xiuLou(p);
 r=checkManifest(xiuLouRaw,xiuLouTrusted,verified44,duplicate);assert.equal(r.passed,false);has(r,"registry37-not-append-only");
 const status=p=>p==="engine/status.ts"?xiuLou(p).replace("manFlip:7","manFlip:8"):xiuLou(p);
 r=checkManifest(xiuLouRaw,xiuLouTrusted,verified44,status);assert.equal(r.passed,false);has(r,"prior-status-evidence-changed");
 const oldDriver=p=>p==="tools/verify-h4a-man.mjs"?xiuLou(p)+"\n// drift":xiuLou(p);
 r=checkManifest(xiuLouRaw,xiuLouTrusted,verified44,oldDriver);assert.equal(r.passed,false);has(r,"prior-status-evidence-changed");
});

const fixedWireRaw=readFileSync(new URL("./manifests/i44-cao-xiu-lou-wire-fix.json",import.meta.url));
const fixedWireTrusted="a4f25549693095f4c4fb7cf619e2304a293a495a9012974976e5b2e31e863373",fixedWireHead="0181c96fb4f4b11a1cd6178640eee6fcfc5020d0";
test("46 actual wire fix keeps identical strict roster, independent sources and old status evidence",()=>{
 const r=runManifest(root,fixedWireRaw,fixedWireTrusted,fixedWireHead,fixedWireHead);assert.equal(r.passed,true,JSON.stringify(r.errors));assert.equal(r.expectedRows,46);assert.equal(r.retainedStatusEvidence.length,9);
 assert.equal(r.git.headTree,"38a427df1021df709037d8bdd1b3bcf065699fbe");
 console.log(JSON.stringify({case:"manifest-46-wire-fix-real",report:r}));
});

const hanRaw=readFileSync(new URL("./manifests/i46-han.json",import.meta.url));
const hanTrusted="d38b8c686932e92561a1f0b7be983b5b690013124e93fa34fe76ab0e0ccf0354",hanHead="31ab24bdf821793fc44c4b56759669fdca729547",verified46=p=>gitRead(root,fixedWireHead,p),han=p=>gitRead(root,hanHead,p);
test("actual first Han candidate is rejected for real malformed old fixture declaration",()=>{
 const r=runManifest(root,hanRaw,hanTrusted,hanHead,hanHead);
 assert.equal(r.passed,false);assert.deepEqual(r.errors.map(e=>e.code),["fixture37-invalid"]);
 console.log(JSON.stringify({case:"manifest-47-han-original-fixture-fail",report:r}));
});
const hanFixedRaw=readFileSync(new URL("./manifests/i46-han-fixture-fix.json",import.meta.url)),hanFixedTrusted="3d68003d665d9e9d991bcf0c120c9b1aa28516edd3b5abc41af23dc623dbc339",hanFixedHead="fd7d2d8ff81d701c755bd58e03bc3ab259c75bdc",hanFixed=p=>gitRead(root,hanFixedHead,p);
test("actual fixed Han exact new fixture, source, specialist conversion lineage and unchanged old proofs",()=>{
 const r=runManifest(root,hanFixedRaw,hanFixedTrusted,hanFixedHead,hanFixedHead);
 assert.equal(r.passed,true,JSON.stringify(r.errors));assert.equal(r.baselineRows,46);assert.equal(r.expectedRows,47);
 assert.equal(r.producerBindings[0].observedBlob,"3ac74d5e37cbf19334977386cc2c2e9a874c453c");assert.equal(r.conversionEvidence.length,11);
 assert.equal(r.git.headTree,"0e7c1451593e640a971bdc9fc5ae63cf94f55475");
 console.log(JSON.stringify({case:"manifest-47-han-fixture-fix-real",report:r}));
});
test("Han exact scope requires conversion evidence, rejects old Yizan/Qing/status/roster or target proof change",()=>{
 let m=JSON.parse(hanFixedRaw);delete m.conversionEvidence;let b=bytes(m);assert.throws(()=>parseManifest(b,hash(b)),/Han conversion evidence required/);
 for(const [path,change] of [["formal/OpenSha/Kernel.lean",s=>s.replace("(s.receipts ++ extraReceipts e.action)","s.receipts")],["formal/OpenSha/Kernel.lean",s=>s.replace("Closing.qMoves s t","true")],["formal/OpenSha/Kernel.lean",s=>s.replace("∧ supplyTargetsMatch s e = true","")],["engine/status.ts",s=>s.replace("manFlip:7","manFlip:8")],["tools/verify-lou.mjs",s=>s+"\n// prior drift"]]){
   const modified=p=>p===path?change(hanFixed(p)):hanFixed(p);const r=checkManifest(hanFixedRaw,hanFixedTrusted,verified46,modified);assert.equal(r.passed,false);has(r,"han-conversion-evidence-mismatch");
 }
 const gen="engine/generated.ts",wrong=p=>{const s=hanFixed(p);if(p!==gen)return s;const rows=roster(s),a=structuredClone(rows);a[45].hp=4;return s.replace("export const pilotRoster = "+JSON.stringify(rows)+" as const;","export const pilotRoster = "+JSON.stringify(a)+" as const;");};
 const r=checkManifest(hanFixedRaw,hanFixedTrusted,verified46,wrong);assert.equal(r.passed,false);has(r,"old37-roster-prefix-changed");
});

const sunLiuRaw=readFileSync(new URL("./manifests/i47-sun-liu.json",import.meta.url));
const sunLiuTrusted="3c8ec4fcca8f195beee133793357934fa80461f07081c73f93accd01c08ddbac",sunLiuHead="1235e4b77ed5e6e00ac79dea56c1b2a819514802",verified47=p=>gitRead(root,hanFixedHead,p),sunLiu=p=>gitRead(root,sunLiuHead,p);
test("actual verified47 to Sun Liu exact alias and status9 with reserved8, all old Han proof source reconstructible",()=>{
 const r=runManifest(root,sunLiuRaw,sunLiuTrusted,sunLiuHead,sunLiuHead);
 assert.equal(r.passed,true,JSON.stringify(r.errors));assert.equal(r.baselineRows,47);assert.equal(r.expectedRows,48);
 assert.equal(r.producerBindings[0].observedBlob,"0a85041c3af85dfaa32e8c7abd4eed3c84ae3d85");
 assert.deepEqual(r.statusExtension.reserved,[{code:8,versionKey:"msgs-3338-classic"}]);
 assert.deepEqual(r.statusExtension.added,[{operation:"sunLiuFlip",code:9}]);assert.equal(r.statusExtension.evidence.length,15);
 console.log(JSON.stringify({case:"manifest-48-sun-liu-real",report:r}));
});
test("Sun Liu explicit alias and status9 cannot use reserved8, old status or alter existing Han/Lou evidence",()=>{
 let m=JSON.parse(sunLiuRaw);m.statusExtension.added[0].code=8;let b=bytes(m);assert.throws(()=>parseManifest(b,hash(b)),/new exact status codes/);
 m=JSON.parse(sunLiuRaw);m.statusExtension.reserved[0].code=9;b=bytes(m);assert.throws(()=>parseManifest(b,hash(b)),/8 reserved/);
 m=JSON.parse(sunLiuRaw);m.statusExtension.prior[6].code=8;b=bytes(m);assert.throws(()=>parseManifest(b,hash(b)),/old status codes immutable/);
 m=JSON.parse(sunLiuRaw);delete m.append[0].profile.skillAliases;b=bytes(m);assert.throws(()=>parseManifest(b,hash(b)),/distinct binding import identifiers|alias required/);
 m=JSON.parse(sunLiuRaw);m.append[0].profile.skillAliases[0].alias="jiyuSkill";b=bytes(m);assert.throws(()=>parseManifest(b,hash(b)),/exact Sun Liu skill alias/);
 for(const [path,change] of [["engine/status.ts",s=>s.replace("sunLiuFlip:9","sunLiuFlip:8")],["formal/OpenSha/Kernel.lean",s=>s.replace("supplyTargetsMatch s e = true","true")],["engine/abilities/pilot-contract.ts",s=>s.replace("jiyuSkill as sunLiuJiyuSkill","jiyuSkill")],["tools/verify-h4b-han.mjs",s=>s+"\n// drift"],["tools/verify-h4c-sun-liu.mjs",s=>s.replace("wrong-code-8","wrong-code-omit")]]){
   const wrong=p=>p===path?change(sunLiu(p)):sunLiu(p),r=checkManifest(sunLiuRaw,sunLiuTrusted,verified47,wrong);assert.equal(r.passed,false);has(r,"status-extension-mismatch");
 }
 const gen="engine/generated.ts",wrongOld=p=>{const s=sunLiu(p);if(p!==gen)return s;const rows=roster(s),a=structuredClone(rows);a[46].hp=3;return s.replace("export const pilotRoster = "+JSON.stringify(rows)+" as const;","export const pilotRoster = "+JSON.stringify(a)+" as const;");};
 const r=checkManifest(sunLiuRaw,sunLiuTrusted,verified47,wrongOld);assert.equal(r.passed,false);has(r,"old37-roster-prefix-changed");
});

const sunFixedRaw=readFileSync(new URL("./manifests/i47-sun-liu-proof-fix.json",import.meta.url));
const sunFixedTrusted="151e87718f5315cfda5ecfb2efb51c5133df06fd6e32af4d250cbe0ed3565d39",sunFixedHead="5086acffe98bb6edad2fccadf118ae2891bb31e0",sunFixed=p=>gitRead(root,sunFixedHead,p);
test("actual Sun Liu proof repair retains exact old Intent and Extension, status9 and all 0-8 guards",()=>{const r=runManifest(root,sunFixedRaw,sunFixedTrusted,sunFixedHead,sunFixedHead);assert.equal(r.passed,true,JSON.stringify(r.errors));assert.equal(r.statusExtension.evidence.length,16);assert.equal(r.git.headTree,"f1cbfda164f5c8c80a7714666a844184630b7212");console.log(JSON.stringify({case:"manifest-48-sun-liu-proof-fix-real",report:r}));});
test("Sun Liu proof repair refuses removing old guard or new disjoint exception, and old status/driver drift",()=>{for(const [path,change] of [["formal/OpenSha/Intent.lean",s=>s.replace('!name.startsWith "rule#" && name ==','name ==')],["formal/OpenSha/Intent.lean",s=>s.replace('def activatedName (id : Nat) := "rule#"','def activatedName (id : Nat) := "rule!"')],["formal/OpenSha/Extension.lean",s=>s.replace("sameName,used,a,b,custom]","sameName,used,a,b]")],["engine/status.ts",s=>s.replace("sunLiuFlip:9","sunLiuFlip:8")],["tools/verify-h4c-sun-liu.mjs",s=>s.replace("wrong-code-8","wrong-code-omit")]]){const r=checkManifest(sunFixedRaw,sunFixedTrusted,verified47,p=>p===path?change(sunFixed(p)):sunFixed(p));assert.equal(r.passed,false);has(r,"status-extension-mismatch");}});

const chenRaw=readFileSync(new URL("./manifests/i48-chen.json",import.meta.url)),chenTrusted="e44179fa46db948558d2be2b9eb45a1b38559fc613c673415e79b519dcaab2a7",chenHead="98edd6f4d820a1aa813a13090bef0bbd7796607a",verified48=p=>gitRead(root,sunFixedHead,p),chen=p=>gitRead(root,chenHead,p);
test("49 source structure exact old48, only reserved8 enabled with provenance, old9 remains",()=>{
 const r=runManifest(root,chenRaw,chenTrusted,chenHead,chenHead);assert.equal(r.passed,true,JSON.stringify(r.errors));assert.equal(r.baselineRows,48);assert.equal(r.expectedRows,49);assert.equal(r.git.headTree,"b8601c587f9b3551a95c9aad721a7266c8423e13");assert.equal(r.statusExtension.evidence.length,30);assert.deepEqual(r.statusExtension.fulfilled,[{code:8,versionKey:"msgs-3338-classic"}]);assert.deepEqual(r.statusExtension.added,[{operation:"chenFlip",code:8}]);console.log(JSON.stringify({case:"manifest-49-chen-original-structure",report:r}));
});
test("Chen status and judgment source exact; wrong code, wrong reservation, prior Sun9, old replay, and wrong final witness reject",()=>{
 let m=JSON.parse(chenRaw);m.statusExtension.added[0].code=9;let b=bytes(m);assert.throws(()=>parseManifest(b,hash(b)),/new exact status codes/);
 m=JSON.parse(chenRaw);m.statusExtension.fulfilled[0].versionKey="msgs-1532-classic";b=bytes(m);assert.throws(()=>parseManifest(b,hash(b)),/reserved8 fulfilled only by Chen/);
 m=JSON.parse(chenRaw);m.statusExtension.prior[8].code=8;b=bytes(m);assert.throws(()=>parseManifest(b,hash(b)),/old status codes immutable/);
 for(const [path,change] of [["engine/status.ts",s=>s.replace("sunLiuFlip:9","sunLiuFlip:8")],["formal/OpenSha/Kernel.lean",s=>s.replace("sunLiuMatches s e.next e.action = true","true")],["formal/OpenSha/Chen.lean",s=>s.replace("inTable s t j","true")],["formal/OpenSha/Extension.lean",s=>s.replace("sameName,used,a,b,custom]","sameName,used,a,b]")],["tools/verify-h4c-sun-liu.mjs",s=>s+"\n// proof drift"],["tools/verify-h4b-chen.mjs",s=>s.replace("[0,1,2,3,4,5,6,7,9]","[0,1,2,3,4,5,6,7]")]]){
 const r=checkManifest(chenRaw,chenTrusted,verified48,p=>p===path?change(chen(p)):chen(p));assert.equal(r.passed,false);has(r,"status-extension-mismatch");}
});

const chenParityRaw=readFileSync(new URL("./manifests/i48-chen-parity.json",import.meta.url)),chenParitySha="390c93f7cabad32336ad669bf31de4299d8a80dcfcc43abcb4b18e5e005785eb",chenParityHead="11cdad8eb20047ffc0cd37e9e69ffdc3f0834ed0",chenParity=p=>gitRead(root,chenParityHead,p);
test("49 exact parity-enhanced scope protects old kernel and 34 source pins",()=>{
 const r=runManifest(root,chenParityRaw,chenParitySha,chenParityHead,chenParityHead);assert.equal(r.passed,true,JSON.stringify(r.errors));assert.equal(r.git.headTree,"f7a5f4cc2b3c94b9c81f7bcedf8206b55788aa8a");assert.equal(r.statusExtension.evidence.length,34);assert.deepEqual(r.statusExtension.fulfilled,[{code:8,versionKey:"msgs-3338-classic"}]);console.log(JSON.stringify({case:"manifest-49-chen-parity-structure",report:r}));
});
test("49 parity scope rejects missing original, broadened retrial, mandatory mutation omission and prior audit drift",()=>{
 for(const [path,change] of [["formal/OpenSha/Chen.lean",s=>s.replace("!(a.pending.any (fun p => p.card == 0) && (t.transfers.drop a.pos).any (fun m => m.src == 0 && m.dst == 2))","true")],["formal/OpenSha/Chen.lean",s=>s.replace("old.dst == (if guiCai then 1 else 3+4*s.actor)","(old.dst == 1 || old.dst == 3+4*s.actor)")],["tools/verify-h4b-chen.mjs",s=>s.replace('"omit-original-pending-zero","swap-wrong-owner"','"swap-wrong-owner"')],["formal/Audit.lean",s=>s.replace("#print axioms OpenSha.Msgs1532.no_repeat","")],["engine/status.ts",s=>s.replace("sunLiuFlip:9","sunLiuFlip:8")]]){
  const r=checkManifest(chenParityRaw,chenParitySha,verified48,p=>p===path?change(chenParity(p)):chenParity(p));assert.equal(r.passed,false);has(r,"status-extension-mismatch");
 }
});

const chenBlob=x=>{const b=Buffer.from(x,"utf8");return createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");};
const chenTypeRaw=readFileSync(new URL("./manifests/i48-chen-type-fix.json",import.meta.url)),chenTypeSha="bd26b70d910e57f044d1ea2c5c459df1bc084db15048aa6c1df91e9b93e67c38",chenTypeHead="a566da41e10ad60bc79214d95f7bac5d953d363f",chenType=p=>gitRead(root,chenTypeHead,p);
test("49 actual one-line type-only repair keeps exact parity proof and all old status guards",()=>{
 const r=runManifest(root,chenTypeRaw,chenTypeSha,chenTypeHead,chenTypeHead);assert.equal(r.passed,true,JSON.stringify(r.errors));assert.equal(r.git.headTree,"091d385e8ac519a98a0281a40550738ee3f826d2");assert.equal(r.statusExtension.evidence.length,34);assert.deepEqual(r.statusExtension.fulfilled,[{code:8,versionKey:"msgs-3338-classic"}]);console.log(JSON.stringify({case:"manifest-49-chen-type-repair-structure",report:r}));
});
test("49 type repair rejects same-file behavior drift, no type widening and unchanged prior 9",()=>{
 const p="engine/abilities/chen-judge-check.ts",m=JSON.parse(chenTypeRaw);const modified=chenType(p).replace("active?.card===0&&t.transfers.some","active?.card===1&&t.transfers.some");m.statusExtension.evidence.find(x=>x.path===p).blob=chenBlob(modified);let raw=bytes(m),r=checkManifest(raw,hash(raw),verified48,x=>x===p?modified:chenType(x));assert.equal(r.passed,false);has(r,"status-extension-mismatch");
 const changed=chenType(p).replace(":readonly string[]=>",":string[]=>");const n=JSON.parse(chenTypeRaw);n.statusExtension.evidence.find(x=>x.path===p).blob=chenBlob(changed);raw=bytes(n);r=checkManifest(raw,hash(raw),verified48,x=>x===p?changed:chenType(x));assert.equal(r.passed,false);has(r,"status-extension-mismatch");
});

const yangRaw=readFileSync(new URL("./manifests/i49-yang.json",import.meta.url)),yangSha="aad843d64007acca19f9f914ca6278c91819baadab4457dc4ee7bf535fefe291",yangHead="38994ad9eeb2adb6474df4bfae62e5bcb0f20364",yangCandidate=p=>gitRead(root,yangHead,p),verified49=p=>gitRead(root,chenTypeHead,p);
test("50 exact Yang scope retains all 49 profiles, statuses and mandatory source",()=>{
 const r=runManifest(root,yangRaw,yangSha,yangHead,yangHead);assert.equal(r.passed,true,JSON.stringify(r.errors));assert.equal(r.baselineRows,49);assert.equal(r.expectedRows,50);assert.equal(r.git.headTree,"87025b1f300c71a1771ecbdd8f5907073c0ecee7");assert.equal(r.yangEvidence.length,35);console.log(JSON.stringify({case:"manifest-50-yang-structure",report:r}));
});
test("50 Yang scope rejects wrong append, prior statuses/drivers, broad legacy compatibility and missing mandatory inputs",()=>{
 for(const [path,change] of [["engine/status.ts",s=>s.replace("chenFlip:8","chenFlip:9")],["tools/verify-h4b-chen.mjs",s=>s+"\n// drift"],["formal/Main.lean",s=>s.replace('unless counts.all (· == 0) do throw "mixed or partial Yang wire fields"',"pure ()")],["tools/verify-h2-yang.mjs",s=>s.replace('run("tools/compare-preflight/real-borrow.mjs","--seed-lightning");',"")],["formal/OpenSha/Kernel.lean",s=>s.replace("Chen.ledgerMatches s e.next e.action = true","true")]]){
   const modified=change(yangCandidate(path));assert.notEqual(modified,yangCandidate(path),"negative fixture actually changes");
   const base=JSON.parse(yangRaw);const pin=base.yangEvidence.find(x=>x.path===path);if(pin)pin.blob=chenBlob(modified);
   const raw=bytes(base),r=checkManifest(raw,hash(raw),verified49,p=>p===path?modified:yangCandidate(p));assert.equal(r.passed,false);has(r,"yang-specialist-evidence-mismatch");
 }
 const bad=JSON.parse(yangRaw);bad.append[0].row.name="msgs-12848-classic";bad.append[0].row.skills=["msgs-12848-classic/sk-12853","msgs-12848-classic/sk-12854"];const raw=bytes(bad);assert.throws(()=>parseManifest(raw,hash(raw)),/reviewed exact Yang/);
});

const yangRepairRaw=readFileSync(new URL("./manifests/i49-yang-legacy-driver-fix.json",import.meta.url)),yangRepairSha="7814cabdd7e4186ddc6da06d0ff36d8b326e0b07a4362395c1eb8a8153506c81",yangRepairHead="39ff1cff2ecb3cb184932a857896755369216a5d",yangRepair=p=>gitRead(root,yangRepairHead,p);
test("50 exact historical driver repair retains all source scope and true previous discipline",()=>{
 const r=runManifest(root,yangRepairRaw,yangRepairSha,yangRepairHead,yangRepairHead);assert.equal(r.passed,true,JSON.stringify(r.errors));assert.equal(r.baselineRows,49);assert.equal(r.expectedRows,50);assert.equal(r.git.headTree,"62a48aa78086515f7cdb1673eac65270107227b9");assert.equal(r.yangEvidence.length,35);console.log(JSON.stringify({case:"manifest-50-yang-legacy-driver-repair",report:r}));
});
test("50 historical driver repair rejects swapping validated driver or omitting actual raw trace identity even if manifest re-pinned",()=>{
 const path="tools/compare-preflight/legacy49-wire.mjs";
 for(const modified of [yangRepair(path).replace('tools/verify-h4b-chen.mjs','tools/verify-other.mjs'),yangRepair(path).replace('assert.equal(sha(raw),row.raw,','assert.ok(true,')]){
   const m=JSON.parse(yangRepairRaw);m.yangEvidence.find(x=>x.path===path).blob=chenBlob(modified);
   const raw=bytes(m),r=checkManifest(raw,hash(raw),verified49,p=>p===path?modified:yangRepair(p));assert.equal(r.passed,false);has(r,"yang-specialist-evidence-mismatch");
 }
});

const qianRaw=readFileSync(new URL("./manifests/i50-qian.json",import.meta.url)),qianSha="106cbbc36e47f2be3720715fc6fe545ec0ebe8d0d727fa9380a104bc3cbae8a1",qianHead="c35283f9af954ee51771c16d2d020adb45e77ba1",qian=p=>gitRead(root,qianHead,p);
test("51 specialist exact source scope, previous 50 and dedicated 10 grant",()=>{
 const r=runManifest(root,qianRaw,qianSha,qianHead,qianHead);assert.equal(r.passed,true,JSON.stringify(r.errors));assert.equal(r.baselineRows,50);assert.equal(r.expectedRows,51);assert.equal(r.git.headTree,"a97b04336a1d0ffb6371a9df553bcfffa5aad3b8");assert.equal(r.qianEvidence.length,31);console.log(JSON.stringify({case:"manifest-51-qian-specialist",report:r}));
});
test("51 specialist rejects missing external pin, undeclared scope or evidence",()=>{
 assert.throws(()=>parseManifest(qianRaw,"0".repeat(64)),/trusted SHA256/);
 const m=JSON.parse(qianRaw);m.qianEvidence.pop();const raw=bytes(m);assert.throws(()=>parseManifest(raw,hash(raw)),/exact Qian specialist/);
 const n=JSON.parse(qianRaw);n.scope="i50-other";const other=bytes(n);assert.throws(()=>parseManifest(other,hash(other)),/reviewed scope only/);
});
test("51 specialist cannot weaken previous status or drivers even in explicitly re-pinned negative fixtures",()=>{
 for(const [path,mutate] of [["engine/status.ts",s=>s.replace("chenFlip:8","chenFlip:10")],["formal/OpenSha/Status.lean",s=>s.replace("else if m.kind = 9 then","else if m.kind = 10 then")],["formal/OpenSha/Kernel.lean",s=>s.replace("YangBorrow.accepts s e.next e.action = true","true")],["formal/Main.lean",s=>s.replace("unless counts.all (· == 0) do throw \"mixed or partial Yang wire fields\"","pure ()")],["formal/Main.lean",s=>s.replace("unless counts.all (· == 0) do throw \"mixed or partial Qian wire fields\"","pure ()")],["tools/verify-h2-yang.mjs",s=>s+"\n// drift"],["tools/verify-h2-qian.mjs",s=>s.replace('run("tools/compare-preflight/real-qian.mjs","--take-fixed");',"")],["engine/abilities/h2-qian.ts",s=>s.replace('if(owner!==g.turn.seat||!exact(g,p)||e.card===null)return;','if(owner!==g.turn.seat||!exact(g,p)||p.life!=="alive"||e.card===null)return;')]]){
  const original=qian(path),modified=mutate(original);assert.notEqual(modified,original);const m=JSON.parse(qianRaw),pin=m.qianEvidence.find(e=>e.path===path);if(pin)pin.blob=chenBlob(modified);
  const raw=bytes(m),r=checkManifest(raw,hash(raw),yangRepair,p=>p===path?modified:qian(p));assert.equal(r.passed,false);has(r,"qian-specialist-evidence-mismatch");
 }
});

const daiRaw=readFileSync(new URL("./manifests/i51-dai.json",import.meta.url)),daiSha="0164055c9ac7da0f928f09717a30a626945db629d2622815eb237756c6aeaf0f",daiHead="9e128dde8909271dd65cae3763f6bec0de022b0d",dai=p=>gitRead(root,daiHead,p);
test("52 exact prior Qian targeted baseline prefix and independently proven Jie Dai source",()=>{
 const r=runManifest(root,daiRaw,daiSha,daiHead,daiHead);assert.equal(r.passed,true,JSON.stringify(r.errors));assert.equal(r.baselineRows,51);assert.equal(r.expectedRows,52);assert.equal(r.git.headTree,"f050c1971d1f78152cc6434f11a1f87c9933a024");assert.equal(r.daiEvidence.length,30);console.log(JSON.stringify({case:"manifest-52-dai-specialist",report:r}));
});
test("52 refuses incorrect external pin, missing path or unreviewed selector",()=>{
 assert.throws(()=>parseManifest(daiRaw,"0".repeat(64)),/trusted SHA256/);
 const m=JSON.parse(daiRaw);m.daiEvidence.pop();const b=bytes(m);assert.throws(()=>parseManifest(b,hash(b)),/exact Jie Dai specialist/);
 const n=JSON.parse(daiRaw);n.scope="i51-other";const r=bytes(n);assert.throws(()=>parseManifest(r,hash(r)),/reviewed scope only/);
});
test("52 re-pinned negative fixtures cannot weaken old Qian status, wire, kernel, private fork or required replay",()=>{
 for(const [path,mutate] of [["engine/status.ts",s=>s.replace("qianGrant:10","qianGrant:9")],["formal/OpenSha/Kernel.lean",s=>s.replace("QianShixia.accepts s e.next e.action = true","true")],["formal/Main.lean",s=>s.replace('unless counts.all (· == 0) do throw "mixed or partial Qian wire fields"',"pure ()")],["formal/Main.lean",s=>s.replace('unless counts.all (· == 0) do throw "mixed or partial Jie Dai wire fields"',"pure ()")],["engine/game.ts",s=>s.replace('pending:{...g.jieDai.pending}','pending:g.jieDai.pending')],["tools/verify-h2-qian.mjs",s=>s+"\n// drift"],["tools/compare-preflight/real-jie-dai.mjs",s=>s.replace("mount-wrong-distance-menu","mount-menu-not-verified")],["tools/verify-h2-jie-dai.mjs",s=>s.replace('[32,"mount"]','[32,"decline"]')]]){
   const original=dai(path),modified=mutate(original);assert.notEqual(modified,original,path);const m=JSON.parse(daiRaw),pin=m.daiEvidence.find(e=>e.path===path);if(pin)pin.blob=chenBlob(modified);
   const raw=bytes(m),r=checkManifest(raw,hash(raw),qian,p=>p===path?modified:dai(p));assert.equal(r.passed,false);has(r,"dai-specialist-evidence-mismatch");
 }
});
