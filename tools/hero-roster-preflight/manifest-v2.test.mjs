import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import {parseApproved,runApproved,checkRetainedSources,checkPrintedWitness,classifyCriticalChanges,requireOrdinary} from "./manifest-v2.mjs";
import {checkParsedManifest} from "./manifest.mjs";
import {gitRead,roster} from "./index.mjs";
const root=fileURLToPath(new URL("../../",import.meta.url));
const raw=readFileSync(new URL("./v2/manifest-i44-cao-xiu-lou.json",import.meta.url));
const approval=readFileSync(new URL("./v2/approval-i44-cao-xiu-lou.json",import.meta.url));
// External trusted coordinator pin, not computed from fixture bytes.
const trusted="41989a6dada3639dae69bb758b9421b5b226e3ead246aeac1665283d76e633e8",head="0181c96fb4f4b11a1cd6178640eee6fcfc5020d0",tree="38a427df1021df709037d8bdd1b3bcf065699fbe";
const sha=x=>createHash("sha256").update(x).digest("hex");
const bytes=x=>Buffer.from(JSON.stringify(x));
const p=()=>parseApproved(raw,approval,trusted);
const baseMemo=new Map(),candidateMemo=new Map();
function cached(cache,ref,path){if(!cache.has(path))cache.set(path,gitRead(root,ref,path));return cache.get(path);}
const base=path=>cached(baseMemo,p().manifest.baseline.commit,path);
const candidate=path=>cached(candidateMemo,head,path);
function hypothetical(changeM,changeA){
 const m=JSON.parse(raw),a=JSON.parse(approval);
 if(changeM)changeM(m);const r=bytes(m);a.manifestSha256=sha(r);if(changeA)changeA(a);
 const b=bytes(a);return {raw:r,approval:b,pin:sha(b)};
}
function runHyp(h){return runApproved(root,h.raw,h.approval,h.pin,head,head);}
test("v2 real exact verified44 to wire-fixed46 with separately supplied root approval",()=>{
 const r=runApproved(root,raw,approval,trusted,head,head);
 assert.equal(r.passed,true);assert.equal(r.head,head);assert.equal(r.tree,tree);
 assert.equal(r.structure.baselineRows,44);assert.equal(r.structure.expectedRows,46);
 assert.equal(r.baseline.record.pr,"99");assert.equal(r.baseline.record.conclusion,"success");
 assert.deepEqual(r.sources.map(s=>s.versionKey),["msgs-3170-classic","msgs-14393-classic"]);
 assert.ok(r.retained.oldTests>0&&r.retained.mandatoryPriorDrivers>=25);
 assert.equal(r.classification.ordinaryEligible,false);
 assert.throws(()=>requireOrdinary(r),/specialist required/);
 console.log(JSON.stringify({case:"approved-v2-46-real",report:r}));
});
test("v2 requires genuinely separate external pin, rejects missing and tampered input",()=>{
 assert.throws(()=>parseApproved(raw,undefined,trusted),/separate coordinator approval/);
 assert.throws(()=>parseApproved(raw,approval,undefined),/external SHA256/);
 assert.throws(()=>parseApproved(raw,approval,"0".repeat(64)),/SHA256 mismatch/);
 assert.throws(()=>parseApproved(Buffer.concat([raw,Buffer.from(" ")]),approval,trusted),/approved manifest SHA256 mismatch/);
 const a=JSON.parse(approval);a.placement="before-h4";
 assert.throws(()=>parseApproved(raw,bytes(a),trusted),/coordinator approval SHA256 mismatch/);
});
test("v2 rejects fake candidate self source and actual false producer parent/anchor",()=>{
 const h=hypothetical(m=>{m.append[0].source.commit=head;},a=>{a.sources[0].commit=head;});
 assert.throws(()=>parseApproved(h.raw,h.approval,h.pin));
 const parent=hypothetical(null,a=>{a.sources[0].parentTree="0".repeat(40);});
 assert.throws(()=>runHyp(parent),/producer parent tree/);
 const anchor=hypothetical(null,a=>{a.sources[0].delivery.blob="0".repeat(40);});
 assert.throws(()=>runHyp(anchor),/exact source anchor/);
 const falseCopy=hypothetical(null,a=>{a.sources[0].module.commit=a.sources[0].parent;});
 assert.throws(()=>runHyp(falseCopy),/acceptance original module commit/);
});
test("v2 refuses failed or foreign actual baseline attestation",()=>{
 const h=hypothetical(null,a=>{const t=a.baseline.attestation;t.pr="81";t.run=52139112072;t.job=161223626827;t.checkout="da12554669dce4f44ea4fdb02e1fa0578bb57523";});
 assert.throws(()=>runHyp(h),/actual verified baseline checkout tree/);
 const h2=hypothetical(null,a=>{a.baseline.attestation.run=52139112072;});
 assert.throws(()=>runHyp(h2),/exact verified baseline CI record/);
});
test("v2 explicit approved placement, old roster and exact scope cannot drift",()=>{
 const wrong=hypothetical(m=>{m.registryImportPlacement="before-h4";},a=>{a.placement="before-h4";});
 let h=parseApproved(wrong.raw,wrong.approval,wrong.pin);
 let r=checkParsedManifest(h.manifest,base,candidate);assert.equal(r.passed,false);assert.ok(r.errors.some(e=>e.code==="registry37-not-append-only"));
 const omit=hypothetical(m=>{m.append.pop();},a=>{a.sources.pop();a.validation.pop();});
 h=parseApproved(omit.raw,omit.approval,omit.pin);
 r=checkParsedManifest(h.manifest,base,candidate);assert.equal(r.passed,false);assert.ok(r.errors.some(e=>e.code==="wrong-append-scope"));
 const duplicate=path=>path==="standard/hero-pilot.ts"?candidate(path).split("\n")[0]+"\n"+candidate(path):candidate(path);
 r=checkParsedManifest(p().manifest,base,duplicate);assert.equal(r.passed,false);assert.ok(r.errors.some(e=>e.code==="registry37-not-append-only"));
 const gen="engine/generated.ts",wrongOld=path=>{const s=candidate(path);if(path!==gen)return s;const rows=roster(s),a=structuredClone(rows);a[43].hp=4;return s.replace("export const pilotRoster = "+JSON.stringify(rows)+" as const;","export const pilotRoster = "+JSON.stringify(a)+" as const;");};
 r=checkParsedManifest(p().manifest,base,wrongOld);assert.equal(r.passed,false);assert.ok(r.errors.some(e=>e.code==="old37-roster-prefix-changed"));
});
test("v2 deterministic old status, mandatory driver, directed test, CI and audit protection",()=>{
 const {manifest,approval}=p();
 for(const [path,change] of [["engine/status.ts",s=>s.replace("manFlip:7","manFlip:8")],["tools/verify-h4a-man.mjs",s=>s+"\n// drift"],["tests/msgs-3300.test.ts",s=>s+"\n// drift"],["tools/ci.mjs",s=>s+"\n// drift"]]){
   assert.throws(()=>checkRetainedSources(root,manifest,approval,base,k=>k===path?change(candidate(k)):candidate(k)),/prior unchanged/);
 }
 const priorRemoved=k=>k==="tools/verify.mjs"?candidate(k).replace('"h4a-man",',""):candidate(k);
 assert.throws(()=>checkRetainedSources(root,manifest,approval,base,priorRemoved),/only append declared mandatory drivers/);
 const audit=k=>k==="formal/Audit.lean"?candidate(k).replace("#print axioms OpenSha.Msgs3300.exact_draw",""):candidate(k);
 assert.throws(()=>checkRetainedSources(root,manifest,approval,base,audit),/preserve old audit/);
});

test("legacy role is not invented: both omit plus exact original printed module per-skill; explicit nonprinted, one omitted or wrong module reject",()=>{
 const x=p().approval.sources[0];
 const a=JSON.parse(gitRead(root,x.acceptance.commit,x.acceptance.path)).skills,d=JSON.parse(gitRead(root,x.delivery.commit,x.delivery.path)).skills;
 const module=gitRead(root,x.module.commit,x.module.path),observed=checkPrintedWitness(a,d,module);
 assert.ok(observed.every(k=>k.roleAbsent===true&&k.declaredRole===null&&k.originWitness));
 const only=structuredClone(a);only[0].role="printed";assert.throws(()=>checkPrintedWitness(only,d,module),/absent in both/);
 const non=structuredClone(a),non2=structuredClone(d);non[0].role="derived";non2[0].role="derived";assert.throws(()=>checkPrintedWitness(non,non2,module),/nonprinted/);
 assert.throws(()=>checkPrintedWitness(a,d,module.replace('sourceId:"printed"','sourceId:"derived"')),/printed module publication/);
 assert.throws(()=>checkPrintedWitness(a,d,module.replace('publish(g,actor,"sk-3173",','notThePublication(g,actor,"sk-3173",')),/printed module publication/);
 const l=p().approval.sources[1],la=JSON.parse(gitRead(root,l.acceptance.commit,l.acceptance.path)).skills,ld=JSON.parse(gitRead(root,l.delivery.commit,l.delivery.path)).skills;
 assert.ok(checkPrintedWitness(la,ld,gitRead(root,l.module.commit,l.module.path)).every(k=>!k.roleAbsent&&k.declaredRole==="printed"));
});

test("real approved 46 structural case is not ordinary: exact critical path classification",()=>{
 const {manifest}=p(),c=classifyCriticalChanges(root,manifest);
 assert.equal(c.ordinaryEligible,false);assert.equal(c.requiresSpecialist,true);
 for(const path of ["engine/model.ts","engine/kernel.ts","formal/OpenSha/State.lean","formal/OpenSha/Pilot.lean"])assert.ok(c.changed.some(x=>x.path===path&&x.before!==x.after),path);
 assert.ok(!c.changed.some(x=>x.path==="engine/status.ts"));
 assert.throws(()=>requireOrdinary({classification:c}),/specialist required/);
});
