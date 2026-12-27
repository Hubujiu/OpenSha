import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {digest} from "../hero-acceptance/index.mjs";
import {matrix} from "./index.mjs";
const base="a".repeat(40),head="b".repeat(40),ledger="c".repeat(40),hand="d".repeat(40),h="e".repeat(64);
const blob=content=>{const b=Buffer.from(content);return createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");};
const file=(path,content)=>({path,content,blob:blob(content)});
const jf=(path,data)=>file(path,JSON.stringify(data));
const header="unit_key,version_key,hero,version,faction,original_batch,proposed_lane,existing_scope,claim_state,voice_work_items,reference_url,wiki_revision,special_review";
const handHeader="unit_key,version_key,hero,version,original_batch,proposed_lane,claim_state,portrait_work,reference_state,reference_url,wiki_revision,file_page,source_sha256,note,release";
function row(id,{unit="u"+id,claim="claimed-batch-02",lane="H1",special="normal"}={}){return [unit,"v"+id,"同名","经典","魏","C1",lane,"active",claim,"3","https://fixture/"+id,"10",special];}
function handRow(r){return [r[0],r[1],r[2],r[3],r[5],r[6],r[8],"未开画","文件已核",r[10],r[11],"file",h,"","pending"];}
function production(r,{skills=[{skillId:"sk-123",title:"同名技",source:"https://fixture/skill",revision:3}],labels=["身份"],module="engine/abilities/shared.ts",voice=[],trial=null}={}){
  return {unit_key:r[0],versionKey:r[1],name:r[2],version:r[3],faction:r[4],owner:r[6],source:r[10],revision:10,sex:"男",hp:4,maxHp:4,history:"原创背景",historyUrl:"fixture",pageLabels:labels,skills,module,test:"tests/shared.test.ts",art:{referenceSha256:h},voice,...(trial?{trial,restore:"checked",lean:"checked"}:{})};
}
function source(pr,kind,records,files=[]){return {pr,kind,head,base,records,files,assets:[],ci:[{id:pr,status:"completed",conclusion:"success"}]};}
function snapshot(rows,sources,handRows=rows.map(handRow)){return {schema:"opensha-hero-matrix-snapshot/1",roster:{ref:ledger,...file("roster.csv",header+"\n"+rows.map(r=>r.join(",")).join("\n")+"\n")},handoff:{ref:hand,...file("handoff.csv",handHeader+"\n"+handRows.map(r=>r.join(",")).join("\n")+"\n")},sources};}
const files=[file("engine/abilities/shared.ts",'import {foo,bar} from "../game.ts"; export const x=1;'),file("tests/shared.test.ts",'test("v1 sk-123",()=>{})')];
const delivery=(d)=>jf("docs/tasks/hero-bundles/deliveries/"+d.versionKey+".json",d);
const report1=()=>{const r=row(1);return matrix(snapshot([r],[source(1,"production",[delivery(production(r))],files)]));};
test("per-version module and test evidence distinct from actual match, voice or formal gate",()=>{
  const out=report1(),x=out.rows[0];assert.equal(out.summary.independentModuleTestCi,1);assert.equal(x.identity.eligibility,"source-listed");assert.equal(x.identity.shared.length,0);assert.equal(x.identity.skillEvents[0].evidence,"missing");assert.equal(x.final,"pending");assert.equal(out.summary.IConsumptionCandidates,1);
});
test("protected or partially claimed groups never recommended",()=>{
  const a=row(1,{unit:"same",claim:"reserved-existing",lane:"H1"}),b=row(2,{unit:"same",claim:"transfer-pending"}),c=row(3,{claim:"transfer-pending"}),d=row(4,{unit:"mixed",claim:"claimed-batch-02"}),e=row(5,{unit:"mixed",claim:"transfer-pending"});
  const out=matrix(snapshot([a,b,c,d,e],[source(1,"production",[delivery(production(d))],files)]));
  assert.deepEqual(out.queue.map(x=>x.unitKey),["u3"]);assert.equal(out.summary.IConsumptionCandidates,0);assert.equal(out.blocked["protected-group"],1);assert.equal(out.blocked["already-claimed-or-mixed"],1);
});
test("transfer only recommends full exact handoff with mode verification, no guessing",()=>{
  const a=row(1,{claim:"transfer-pending"}),b=row(2,{claim:"transfer-pending"}),c=row(3,{claim:"transfer-pending",special:"pending"});
  const handRows=[handRow(a),handRow(b),handRow(c)];handRows[1][10]="stale";
  const out=matrix(snapshot([a,b,c],[],handRows));assert.equal(out.queue.length,1);assert.equal(out.queue[0].action,"verify-target-mode-before-development");assert.equal(out.blocked["handoff-not-confirmed"],1);assert.equal(out.blocked["special-review"],1);
});
test("preview and unknown modes are not integration recommendations",()=>{
  const a=row(1),b=row(2),x=production(a),y=production(b,{labels:[]});x.availability="仅爆料版本";
  const out=matrix(snapshot([a,b],[source(1,"production",[delivery(x),delivery(y)],files)]));assert.equal(out.summary.IConsumptionCandidates,0);assert.equal(out.rows[0].identity.eligibility,"preview-only");assert.equal(out.rows[1].identity.eligibility,"unknown");
});
test("copied delivery in I does not count; report-only skills not explicit triggers",()=>{
  const a=row(1),d=production(a),i={versionKey:"v1",mode:"identity-pilot-v1",skills:["sk-123"],verification:{identity:"node verify",moves:20,application:"nsh test"},acceptance:{skills:{"sk-123":{branches:["base"],unobserved:[]}}}};
  const out=matrix(snapshot([a],[source(1,"production",[delivery(d)],files),source(2,"identity",[delivery(d),jf("docs/tasks/hero-bundles/integration/v1.json",i)])]));
  assert.equal(out.summary.productionRecords,1);assert.equal(out.summary.identitySharedPilot,1);assert.equal(out.summary.identityExplicitEventAllSkills,0);assert.equal(out.rows[0].identity.skillEvents[0].evidence,"branch-report-only");assert.equal(out.summary.IConsumptionCandidates,0);
});
test("isolated trial must bind explicit event to the same version; shared identity not inferred",()=>{
  const a=row(1),d=production(a,{trial:{versionKey:"v1",steps:20,result:"win",events:[{versionKey:"v2",skillId:"sk-123",branchId:"base",seq:1,at:1}]}});
  let out=matrix(snapshot([a],[source(1,"production",[delivery(d)],files)]));assert.equal(out.summary.identityIsolatedPilot,1);assert.equal(out.summary.identityExplicitEventAllSkills,0);
  d.trial.events[0].versionKey="v1";out=matrix(snapshot([a],[source(1,"production",[delivery(d)],files)]));assert.equal(out.summary.identityExplicitEventAllSkills,1);assert.equal(out.summary.identitySharedPilot,0);
});
test("historical ranked local pilot not current season authorization",()=>{
  const a=row(1),d=production(a),r={versionKey:"v1",mode:"contest-pairs-pilot-1-v1",eligibility:{source:"fixture",scope:"historical",changes:[{season:"2025 S4",url:"fixture"}]},run:{moves:10,winner:0,verification:"checked",events:[{seq:1,revision:1,origin:{versionKey:"v1",skillId:"sk-123",branchId:"base"}}]}};
  const out=matrix(snapshot([a],[source(1,"production",[delivery(d)],files),source(2,"ranked",[jf("docs/tasks/hero-bundles/ranked/v1.json",r)])]));
  assert.equal(out.summary.rankedTrial,1);assert.equal(out.rows[0].ranked.eligibility,"historical-pool-reported");assert.equal(out.rows[0].ranked.season,null);assert.ok(out.rows[0].next.includes("verify-target-ranked-season"));assert.equal(out.summary.finalPass,0);
});
test("audio reference in either schema is not an accepted recording or playback",()=>{
  const a=row(1),d=production(a,{voice:[{address:{versionKey:"v1",kind:"skill",skillId:"sk-123",sourceId:"printed",branchId:"base"},subtitle:"原创句",trigger:"释放时",delivery:{audio:"art/voice/hero/a.wav",sha256:h}}]});
  const x=matrix(snapshot([a],[source(1,"production",[delivery(d)],files)])).rows[0];assert.equal(x.voice.recordingRefs,1);assert.equal(x.voice.indexedRepoFiles,0);assert.equal(x.voice.realPlayback,"pending");
});
test("same name alone cannot group; exact shared blob and skill revision only candidate hints",()=>{
  const a=row(1),b=row(2),x=production(a),y=production(b,{module:"engine/abilities/other.ts",skills:[{skillId:"sk-124",title:"同名技",source:"fixture",revision:3}]});
  const f2=[file("engine/abilities/other.ts","export const y=2;"),files[1]];
  let out=matrix(snapshot([a,b],[source(1,"production",[delivery(x)],files),source(2,"production",[delivery(y)],f2)]));assert.equal(out.reuse.length,0);
  y.module=x.module;y.skills=x.skills;out=matrix(snapshot([a,b],[source(1,"production",[delivery(x)],files),source(2,"production",[delivery(y)],files)]));assert.ok(out.reuse.some(g=>g.kind==="same-module-blob"));assert.ok(out.reuse.some(g=>g.kind==="exact-skill-revision"));assert.ok(out.reuse.every(g=>g.action==="review-common-adapter-and-test-each-version"));
});
test("conflicting primary delivery records deny consumption; bad blob fails",()=>{
  const a=row(1),x=production(a),y=production(a);y.history="different";
  const s=snapshot([a],[source(1,"production",[delivery(x)],files),source(2,"production",[delivery(y)],files)]);
  assert.equal(matrix(s).rows[0].delivery,"conflicting-production-records");assert.equal(matrix(s).summary.IConsumptionCandidates,0);
  s.sources[0].records[0].content+=" ";assert.throws(()=>matrix(s),/invalid record evidence/);
});
test("full pinned QA report required for final flag, wrong candidate and partial scope rejected",()=>{
  const a=row(1),d=production(a),s=snapshot([a],[source(1,"production",[delivery(d)],files)]);
  const raw=JSON.stringify({candidate:head,rosterSha256:digest(Buffer.from(s.roster.content)),rows:[{versionKey:"v1",status:"pass",deliverySha256:digest(Buffer.from(JSON.stringify(d))),receiptSha256:h}]});
  assert.throws(()=>matrix(s,{gateReport:raw,gateDigest:digest(Buffer.from(raw)),gateCandidate:base}),/gate scope/);
  assert.throws(()=>matrix(s,{gateReport:raw,gateDigest:h,gateCandidate:head}),/untrusted/);
  const partial=JSON.stringify({candidate:head,rosterSha256:digest(Buffer.from(s.roster.content)),rows:[]});
  assert.throws(()=>matrix(s,{gateReport:partial,gateDigest:digest(Buffer.from(partial)),gateCandidate:head}),/incomplete gate scope/);
  assert.equal(matrix(s,{gateReport:raw,gateDigest:digest(Buffer.from(raw)),gateCandidate:head}).summary.finalPass,1);
  const stale=JSON.stringify({...JSON.parse(raw),rows:[{versionKey:"v1",status:"pass",deliverySha256:h,receiptSha256:h}]});
  assert.equal(matrix(s,{gateReport:stale,gateDigest:digest(Buffer.from(stale)),gateCandidate:head}).summary.finalPass,0);
});
