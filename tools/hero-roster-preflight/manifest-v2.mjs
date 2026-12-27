import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {performance} from "node:perf_hooks";
import {parseManifest,checkParsedManifest} from "./manifest.mjs";
import {gitRead} from "./index.mjs";
const hash=x=>createHash("sha256").update(x).digest("hex");
const oid=/^[a-f0-9]{40}$/,digest=/^[a-f0-9]{64}$/,name=/^[a-z0-9-]{1,80}$/;
const unique=(a,label)=>assert.equal(new Set(a).size,a.length,label+" unique");
const match=(v,re,label)=>assert.ok(typeof v==="string"&&re.test(v),label);
function exact(v,keys,label){assert.ok(v&&typeof v==="object"&&!Array.isArray(v),label+" object");assert.deepEqual(Object.keys(v).sort(),keys.slice().sort(),label+" fields");return v;}
const sha=(v,label)=>match(v,oid,label);
const gt=(root,...args)=>execFileSync("git",["-C",root,...args],{encoding:"utf8",maxBuffer:32*1024*1024,stdio:["ignore","pipe","pipe"]}).trim();
const tree=(root,ref)=>gt(root,"rev-parse",ref+"^{tree}");
const fileBlob=(root,ref,path)=>gt(root,"rev-parse",ref+":"+path);
const ancestor=(root,a,b)=>{try{gt(root,"merge-base","--is-ancestor",a,b);return true;}catch{return false;}};
const sourceFile=(s,label)=>{exact(s,["commit","path","blob"],label);sha(s.commit,label+" commit");sha(s.blob,label+" blob");};
const safeKey=k=>k.slice(0,-"-classic".length);
function pinnedJSON(raw,pin,label){match(pin,digest,label+" external SHA256");assert.equal(hash(raw),pin,label+" SHA256 mismatch");return JSON.parse(raw.toString("utf8"));}
export function parseApproved(raw,approvalRaw,approvalPin){
 assert.ok(Buffer.isBuffer(approvalRaw),"separate coordinator approval bytes required");
 const a=pinnedJSON(approvalRaw,approvalPin,"coordinator approval");
 exact(a,["schema","manifestSha256","baseline","candidate","placement","sources","validation","invariantPolicy"],"approval");
 assert.equal(a.schema,"opensha-append-approval/1");assert.equal(a.invariantPolicy,"strict-existing-tests-drivers-status-v1");
 const m=pinnedJSON(raw,a.manifestSha256,"approved manifest");
 exact(m,["schema","scope","baseline","candidate","append","fixtureComment","registryImportPlacement"],"v2 manifest");
 assert.equal(m.schema,"opensha-roster-scope/2");
 assert.ok(["file-start","before-h4"].includes(m.registryImportPlacement),"finite exact import placement");
 assert.equal(a.placement,m.registryImportPlacement,"approved exact import placement");
 const {registryImportPlacement:placement,...n}=m;
 // Reuse every existing exact row/profile/path/name/revision/skill/source
 // validator, without invoking the legacy per-scope placement selector.
 // This conversion is local only; raw v2 bytes were already externally pinned.
 const normalized={...n,schema:"opensha-roster-scope/1",scope:"trusted-append-v2"};
 const nb=Buffer.from(JSON.stringify(normalized));const parsed=parseManifest(nb,hash(nb));
 match(m.scope,name,"scope");parsed.scope=m.scope;
 if(placement==="file-start")parsed.registryImportPlacement="file-start";
 assert.ok(parsed.append.every(x=>x.row.name.endsWith("-classic")&&!x.source.patch),"v2 is exact classic, independent source-only, no patch or new status extension");
 const b=exact(a.baseline,["commit","tree","attestation"],"approved baseline");
 assert.equal(b.commit,parsed.baseline.commit);assert.equal(b.tree,parsed.baseline.tree);
 const ca=exact(a.candidate,["commit","tree"],"approved candidate");
 assert.deepEqual(ca,parsed.candidate);
 const at=exact(b.attestation,["commit","path","blob","checkout","run","job","pr"],"baseline attestation");
 for(const k of ["commit","blob","checkout"])sha(at[k],"attestation "+k);
 match(at.path,/^docs\/tasks\/hero-bundles\/ci-checkout-attestations-[0-9]{8}\.json$/,"baseline attestation path");
 assert.ok(Number.isSafeInteger(at.run)&&at.run>0&&Number.isSafeInteger(at.job)&&at.job>0);match(at.pr,/^[0-9]+$/,"attestation PR");
 assert.ok(Array.isArray(a.sources)&&a.sources.length===parsed.append.length&&Array.isArray(a.validation)&&a.validation.length===parsed.append.length);
 for(let i=0;i<parsed.append.length;i++){
   const x=parsed.append[i],s=exact(a.sources[i],["versionKey","commit","tree","parent","parentTree","addedFiles","module","acceptance","delivery"],"source approval");
   assert.equal(s.versionKey,x.row.name);assert.equal(s.commit,x.source.commit);
   for(const k of ["commit","tree","parent","parentTree"])sha(s[k],"source "+k);
   assert.notEqual(s.commit,ca.commit);assert.notEqual(s.commit,b.commit);
   assert.notEqual(s.parent,ca.commit);assert.notEqual(s.parent,b.commit);
   const unit=safeKey(x.row.name);
   sourceFile(s.module,"producer module");sourceFile(s.acceptance,"acceptance anchor");sourceFile(s.delivery,"delivery anchor");
   assert.equal(s.module.path,"engine/abilities/"+unit+".ts");
   assert.equal(s.acceptance.path,"docs/tasks/hero-bundles/acceptance/"+x.row.name+".json");
   assert.equal(s.delivery.path,"docs/tasks/hero-bundles/deliveries/"+unit+".json");
   assert.ok(Array.isArray(s.addedFiles)&&s.addedFiles.length>=1&&s.addedFiles.length<=2);
   for(const f of s.addedFiles){exact(f,["path","blob"],"source-only added file");sha(f.blob,"source-only blob");assert.ok([x.profile.path,"docs/tasks/hero-bundles/bindings/"+x.row.name+"-source-pin.json"].includes(f.path),"only binding or exact per-version pin record");}
   unique(s.addedFiles.map(f=>f.path),"source added paths");assert.ok(s.addedFiles.some(f=>f.path===x.profile.path&&f.blob===x.profile.blob),"binding included in independent source diff");
   const v=exact(a.validation[i],["versionKey","driver","driverBlob","tests","auditAxioms"],"per-version validation");
   assert.equal(v.versionKey,x.row.name);match(v.driver,name,"driver name");sha(v.driverBlob,"new driver blob");
   assert.ok(Array.isArray(v.tests)&&v.tests.length>=1&&v.tests.length<=8);
   for(const t of v.tests){exact(t,["path","blob"],"new directed test");match(t.path,/^tests\/[A-Za-z0-9_-]+\.test\.ts$/,"directed test path");sha(t.blob,"directed test blob");}
   unique(v.tests.map(t=>t.path),"directed test paths");
   const page=unit.slice("msgs-".length),theorem=new RegExp("^OpenSha\\.Msgs"+page+"\\.[A-Za-z_][A-Za-z0-9_]*$");
   assert.ok(Array.isArray(v.auditAxioms)&&v.auditAxioms.length<=32);for(const n of v.auditAxioms)match(n,theorem,"exact per-version audit theorem");
   unique(v.auditAxioms,"version audit theorem names");
 }
 unique(a.sources.map(s=>s.commit),"source commits");unique(a.validation.map(v=>v.driver),"per-version drivers");
 unique(a.validation.flatMap(v=>v.tests.map(t=>t.path)),"per-version test files");
 return {manifest:parsed,approval:a,approvalSha256:approvalPin,manifestSha256:a.manifestSha256};
}
function checkAnchor(root,ref){
 const actual=fileBlob(root,ref.commit,ref.path);assert.equal(actual,ref.blob,"exact source anchor "+ref.path);
 return gitRead(root,ref.commit,ref.path);
}
export function checkPrintedWitness(acceptanceSkills,deliverySkills,module){
 assert.equal(acceptanceSkills.length,deliverySkills.length,"skill metadata arity");
 return acceptanceSkills.map((k,i)=>{
   const d=deliverySkills[i],ap=Object.hasOwn(k,"role"),dp=Object.hasOwn(d,"role");
   assert.equal(ap,dp,"legacy role must be absent in both metadata anchors");
   assert.equal(k.skillId,d.skillId);assert.equal(k.title,d.title);assert.equal(k.revision,d.revision);
   if(ap){assert.equal(k.role,"printed","nonprinted acceptance role");assert.equal(d.role,"printed","nonprinted delivery role");return {id:k.skillId,roleAbsent:false,declaredRole:"printed"};}
   const origin='sourceId:"printed" as const',call="publish(g,actor,"+JSON.stringify(k.skillId)+",";
   assert.ok(module.includes(origin)&&module.includes(call),"legacy role absent requires exact printed module publication for each skill");
   return {id:k.skillId,roleAbsent:true,declaredRole:null,originWitness:{literal:origin,call}};
 });
}
function sourceCheck(root,m,a){
 const out=[];
 for(let i=0;i<m.append.length;i++){
   const x=m.append[i],s=a.sources[i],p=x.profile;
   assert.equal(tree(root,s.commit),s.tree,"source-only commit tree");
   assert.equal(tree(root,s.parent),s.parentTree,"producer parent tree");
   assert.equal(gt(root,"rev-list","--parents","-n","1",s.commit),s.commit+" "+s.parent,"independent source-only parent");
   assert.ok(!ancestor(root,s.commit,m.candidate.commit)&&!ancestor(root,m.candidate.commit,s.commit),"independent source-only commit not candidate lineage");
   const actual=gt(root,"diff-tree","--no-commit-id","--name-status","-r",s.parent,s.commit).split("\n").sort();
   assert.deepEqual(actual,s.addedFiles.map(f=>"A\t"+f.path).sort(),"exact source-only addition paths");
   for(const f of s.addedFiles)assert.equal(fileBlob(root,s.commit,f.path),f.blob,"source-only added blob");
   const module=checkAnchor(root,s.module);
   assert.equal(gitRead(root,s.parent,s.module.path),module,"producer parent has original module bytes");
   assert.equal(fileBlob(root,s.parent,s.module.path),s.module.blob,"producer parent carries exact original module blob");
   const moduleAncestor=ancestor(root,s.module.commit,s.parent);
   const accept=JSON.parse(checkAnchor(root,s.acceptance)),deliveryRaw=checkAnchor(root,s.delivery),delivery=JSON.parse(deliveryRaw);
   assert.equal(accept.moduleCommit,s.module.commit,"acceptance original module commit");
   assert.equal(accept.candidateCommit,s.parent,"acceptance producer candidate commit");
   assert.equal(delivery.evidenceCommit,s.module.commit,"delivery exact original implementation commit");
   assert.equal(accept.delivery,"../deliveries/"+safeKey(x.row.name)+".json","acceptance exact delivery path");
   assert.equal(accept.deliverySha256,hash(deliveryRaw),"acceptance exact delivery SHA256");
   const fields=v=>({versionKey:v.versionKey,name:v.name,hp:v.hp,gender:v.sex,faction:v.faction,revision:v.revision,skills:v.skills.map(k=>({id:k.skillId,title:k.title,revision:k.revision,role:k.role}))});
   const av=fields(accept),dv=fields(delivery);assert.deepEqual(av,dv,"acceptance/delivery exact identity and skills");
   const {skills,...attrs}=av;assert.deepEqual(attrs,{versionKey:x.row.name,name:x.displayName,hp:x.row.hp,gender:x.row.gender,faction:x.row.faction,revision:x.revision});
   assert.deepEqual(skills.map(k=>x.row.name+"/"+k.id),x.row.skills);assert.ok(skills.every(k=>Number.isSafeInteger(k.revision)&&k.revision>0&&typeof k.title==="string"&&k.title.length>0));
   const roles=checkPrintedWitness(accept.skills,delivery.skills,module);
   const bindings=gitRead(root,s.commit,p.path);assert.equal(fileBlob(root,s.commit,p.path),p.blob);
   assert.equal(gitRead(root,m.candidate.commit,p.path),bindings,"candidate uses exact independent binding bytes");
   const declaration=skills.map((k,j)=>"export const "+p.skills.symbols[j]+"={versionKey:"+p.hero+".versionKey,id:"+JSON.stringify(k.id)+",key:"+JSON.stringify(x.row.name+"/"+k.id)+",title:"+JSON.stringify(k.title)+"} as const;");
   for(const d of declaration)assert.equal(bindings.split(d).length,2,"exact approved printed title");
   out.push({versionKey:x.row.name,source:s.commit,sourceTree:s.tree,parent:s.parent,parentTree:s.parentTree,bindingBlob:p.blob,metadata:{acceptance:s.acceptance,delivery:s.delivery,module:s.module,skillRevisions:skills.map(k=>[k.id,k.revision]),roles},lineage:{kind:moduleAncestor?"ancestral-and-equal-blob":"acceptance-and-delivery-anchored-equal-blob-copy",actualModuleAncestor:moduleAncestor,originalModuleBlob:s.module.blob,producerModuleBlob:fileBlob(root,s.parent,s.module.path)},qualification:"identity metadata binding only; independent source review and rights not inferred"});
 }
 return out;
}
function baselineCheck(root,m,a){
 const {baseline:b}=a,{attestation:at}=b;
 assert.equal(tree(root,b.commit),b.tree,"approved baseline raw Git tree");
 assert.equal(tree(root,at.checkout),b.tree,"actual verified baseline checkout tree");
 assert.ok(ancestor(root,b.commit,at.checkout),"baseline head ancestor of attested checkout");
 assert.ok(ancestor(root,b.commit,m.candidate.commit),"candidate descends from exact approved baseline");
 assert.notEqual(at.commit,m.candidate.commit,"independent attestation ref");
 assert.equal(fileBlob(root,at.commit,at.path),at.blob,"coordinator attestation blob");
 const doc=JSON.parse(gitRead(root,at.commit,at.path));
 const matches=doc.receipts.filter(r=>r.pr===at.pr&&r.run===at.run&&r.job===at.job&&r.head===b.commit&&r.checkout===at.checkout);
 assert.equal(matches.length,1,"exact verified baseline CI record");
 const r=matches[0];assert.equal(r.conclusion,"success");assert.equal(r.equal,true);
 assert.equal(r.headTree,b.tree);assert.equal(r.checkoutTree,b.tree);
 assert.ok(typeof r.scope==="string"&&r.scope.includes("proof")&&!/proof (?:not|failed)/.test(r.scope),"attested full code/proof baseline, not host or structure");
 return {commit:b.commit,tree:b.tree,attestation:at,record:r};
}
function paths(root,ref){const result=execFileSync("git",["-C",root,"ls-tree","-r","-z",ref,"--","tests","tools",".github/workflows"],{encoding:"utf8",maxBuffer:32*1024*1024});const out=new Map();for(const line of result.split("\0").filter(Boolean)){const match=line.match(/^\d+ blob ([a-f0-9]{40})\t(.+)$/);assert.ok(match,"regular source files");out.set(match[2],match[1]);}return out;}
export function checkRetainedSources(root,m,a,overrideBase,overrideCandidate){
 const readBase=overrideBase??(path=>gitRead(root,m.baseline.commit,path)),readCandidate=overrideCandidate??(path=>gitRead(root,m.candidate.commit,path)),overridden=!!overrideBase||!!overrideCandidate;
 const b=paths(root,m.baseline.commit),c=paths(root,m.candidate.commit),exceptions=new Set(["tests/pilot-roster-contract.ts","tests/qingjian-migration.test.ts"]);
 // Exceptions still have complete exact append-only fixture/legacy suffix
 // comparison in checkParsedManifest. No other old directed case may change.
 const oldTests=[...b.keys()].filter(p=>p.startsWith("tests/")&&!exceptions.has(p));
 const oldDrivers=[...b.keys()].filter(p=>/^tools\/verify-.+\.mjs$/.test(p));
 const workflows=[...b.keys()].filter(p=>p.startsWith(".github/workflows/"));
 const unchanged=[...oldTests,...oldDrivers,...workflows,"tools/ci.mjs","engine/status.ts","formal/OpenSha/Status.lean","formal/OpenSha/Kernel.lean"];
 unique(unchanged,"retained source paths");
 for(const path of unchanged){
   if(overridden)assert.equal(readCandidate(path),readBase(path),"prior unchanged "+path);
   else assert.equal(c.get(path)??fileBlob(root,m.candidate.commit,path),b.get(path)??fileBlob(root,m.baseline.commit,path),"prior unchanged "+path);
 }
 const oldAudit=readBase("formal/Audit.lean"),newAudit=a.validation.flatMap(v=>v.auditAxioms);
 unique(newAudit,"new audit axioms");assert.ok(newAudit.every(n=>!oldAudit.includes("#print axioms "+n+"\n")),"new audit axioms only");
 const auditExpected=oldAudit+(newAudit.length?"\n"+newAudit.map(n=>"#print axioms "+n).join("\n")+"\n":"");
 assert.equal(readCandidate("formal/Audit.lean"),auditExpected,"preserve old audit and append declared theorem names only");
 const oldVerify=readBase("tools/verify.mjs");
 const hit=[...oldVerify.matchAll(/^for\(const driver of (\[.*\])\)$/gm)];assert.equal(hit.length,1,"known mandatory driver list");
 const oldNames=JSON.parse(hit[0][1]),newNames=a.validation.map(v=>v.driver);
 assert.ok(oldNames.every(v=>name.test(v)));unique([...oldNames,...newNames],"mandatory driver names");
 for(const n of oldNames)assert.ok(b.has("tools/verify-"+n+".mjs"),"previous mandatory driver file "+n);
 const expected=oldVerify.replace(hit[0][0],"for(const driver of "+JSON.stringify([...oldNames,...newNames])+")");
 assert.equal(readCandidate("tools/verify.mjs"),expected,"only append declared mandatory drivers, no other source change");
 for(const v of a.validation){
   const p="tools/verify-"+v.driver+".mjs";
   assert.ok(!b.has(p),"new driver not old");assert.equal(c.get(p),v.driverBlob,"exact approved new per-version driver");
   for(const t of v.tests){assert.ok(!b.has(t.path),"new directed file not old");assert.equal(c.get(t.path),t.blob,"exact approved new per-version test");}
 }
 return {oldTests:oldTests.length,oldDrivers:oldDrivers.length,mandatoryPriorDrivers:oldNames.length,oldWorkflows:workflows.length,unchangedStatusAndCi:4,retainedFileCount:unchanged.length,auditAppend:newAudit,newDrivers:newNames,newDirectedTests:a.validation.flatMap(v=>v.tests.map(t=>t.path)),exactAppendOnlyExceptions:[...exceptions]};
}
// Fixed specialist boundary. Data approvals cannot remove paths from this
// list. Exact roster/driver/audit additions are checked separately above.
const specialistPaths=[
 ["engine/model.ts","engine effect/save schema"],
 ["engine/kernel.ts","live kernel/projection"],
 ["engine/status.ts","status operation ledger"],
 ["engine/conversions.ts","physical conversion ledger"],
 ["engine/codes.ts","wire codes"],
 ["engine/match.ts","save/restore"],
 ["engine/game.ts","shared command/receipt/scheduler boundary"],
 ["engine/intent.ts","live authorization predicate"],
 ["formal/OpenSha/State.lean","Lean wire/frame schema"],
 ["formal/OpenSha/Kernel.lean","formal identity transition kernel"],
 ["formal/OpenSha/Status.lean","formal status"],
 ["formal/OpenSha/Conversions.lean","formal conversion ledger"],
 ["formal/OpenSha/Extension.lean","formal receipt/extension proofs"],
 ["formal/OpenSha/Pilot.lean","formal shared hero replay proof"],
 ["formal/OpenSha/Intent.lean","formal authorization predicate"],
 ["formal/Main.lean","formal verification entry"]
];
export function classifyCriticalChanges(root,m){
 const changed=[];
 for(const [path,category] of specialistPaths){
   // Missing path is not approval: git errors fail the entire check.
   const before=fileBlob(root,m.baseline.commit,path),after=fileBlob(root,m.candidate.commit,path);
   if(before!==after)changed.push({path,category,before,after});
 }
 return {ordinaryEligible:changed.length===0,requiresSpecialist:changed.length>0,changed,checkedPaths:specialistPaths.map(([path])=>path),qualification:"structure is never full code/proof; any critical path drift blocks default ordinary admission"};
}
export function requireOrdinary(report){assert.ok(report.classification.ordinaryEligible,"specialist required: "+report.classification.changed.map(x=>x.path).join(", "));return report;}
export function runApproved(root,raw,approval,approvalPin,head,checkout){
 const start=performance.now(),p=parseApproved(raw,approval,approvalPin),m=p.manifest;
 assert.equal(head,m.candidate.commit,"approved immutable head");sha(checkout,"actual checkout SHA");
 assert.equal(tree(root,head),m.candidate.tree,"approved exact candidate tree");
 assert.equal(tree(root,checkout),m.candidate.tree,"actual checkout equal exact tree");assert.ok(ancestor(root,head,checkout),"candidate ancestor of actual checkout");
 const baseline=baselineCheck(root,m,p.approval);
 const report=checkParsedManifest(m,path=>gitRead(root,m.baseline.commit,path),path=>gitRead(root,head,path));
 assert.equal(report.passed,true,JSON.stringify(report.errors));
 const sources=sourceCheck(root,m,p.approval),retained=checkRetainedSources(root,m,p.approval),classification=classifyCriticalChanges(root,m);
 return {schema:"opensha-approved-append-preflight/2",scope:m.scope,passed:true,manifestSha256:p.manifestSha256,approvalSha256:p.approvalSha256,baseline,head,tree:m.candidate.tree,checkout,structure:report,sources,retained,classification,elapsedMs:Number((performance.now()-start).toFixed(3)),qualification:"External approval pin supplied by trusted coordinator, not candidate; structure and provenance only; still requires individual real games and full code/proof, rights/media not certified"};
}
function main(args){
 const o={};for(let i=0;i<args.length;i+=2){assert.ok(["--root","--manifest","--approval","--approval-sha","--head","--checkout","--mode"].includes(args[i])&&args[i+1]&&!Object.hasOwn(o,args[i]),"invalid options");o[args[i]]=args[i+1];}
 assert.ok(o["--approval"]&&o["--approval-sha"],"separate coordinator approval and external pin required");
 const mode=o["--mode"]??"ordinary";assert.ok(["ordinary","structure-experiment"].includes(mode),"ordinary or explicit structure-experiment mode");
 const report=runApproved(resolve(o["--root"]??"."),readFileSync(o["--manifest"]),readFileSync(o["--approval"]),o["--approval-sha"],o["--head"],o["--checkout"]);
 report.mode=mode;report.admission=mode==="structure-experiment"?"not-requested":report.classification.ordinaryEligible?"ordinary-structure-eligible":"specialist-required";
 console.log(JSON.stringify(report,null,2));
 if(mode==="ordinary")requireOrdinary(report);
}
if(import.meta.main){try{main(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=2;}}
