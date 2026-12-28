import test from "node:test";
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {mkdtempSync,writeFileSync,rmSync,readFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {audit,restoreCommand} from "./verify.mjs";

const cli=fileURLToPath(new URL("index.mjs",import.meta.url));
function fixture(t){
  const repo=mkdtempSync(join(tmpdir(),"opensha-preservation-"));
  t.after(()=>rmSync(repo,{recursive:true,force:true}));
  const git=(...args)=>execFileSync("git",["-C",repo,...args],{encoding:"utf8",windowsHide:true}).trim();
  git("init","--quiet","--initial-branch=main");
  git("config","user.name","Preservation fixture");git("config","user.email","fixture@example.invalid");
  writeFileSync(join(repo,"base.txt"),"accepted product\n");git("add","base.txt");git("commit","--quiet","-m","Accepted baseline");
  const base=git("rev-parse","HEAD"),baseTree=git("rev-parse","HEAD^{tree}");
  git("switch","--quiet","-c","feature/pending");
  writeFileSync(join(repo,"candidate.txt"),"unaccepted experiment\n");git("add","candidate.txt");git("commit","--quiet","-m","Pending candidate");
  const feature=git("rev-parse","HEAD"),featureTree=git("rev-parse","HEAD^{tree}");
  git("switch","--quiet","main");
  const target=git("commit-tree",baseTree,"-p",base,"-p",feature,"-m","Preserve original history without feature activation");
  const capturedAt=new Date().toISOString();
  const manifest={schema:"opensha.branch-consolidation/v1",repository:"example/OpenSha",capturedAt,
    defaultBranch:"main",baseMain:base,branchCount:2,branches:[
      {name:"main",sha:base,tree:baseTree,disposition:"integrated"},
      {name:"feature/pending",sha:feature,tree:featureTree,disposition:"archived-pending",decisionIds:["D01"]}
    ]};
  const snapshot={schema:"opensha.remote-refs/v1",repository:"example/OpenSha",capturedAt,defaultBranch:"main",
    complete:true,branchCount:2,source:"fixture",branches:[
      {name:"main",sha:target,protected:true},{name:"feature/pending",sha:feature,protected:false}
    ]};
  return {repo,git,base,baseTree,feature,featureTree,target,manifest,snapshot,
    check(overrides={}){return audit({repo,target,manifest,snapshot,...overrides});}};
}

test("preserved history permits reference cleanup without claiming runtime acceptance or changing the repository",t=>{
  const f=fixture(t),refs=f.git("for-each-ref"),index=readFileSync(join(f.repo,".git","index"));
  const report=f.check();
  assert.equal(report.verificationPassed,true);assert.equal(report.deleteReady,true);
  assert.equal(report.objectGraphComplete,true);assert.equal(report.missingObjectCount,0);
  assert.ok(report.objectCount>0);
  assert.equal(report.runtimeAcceptance,"not-assessed");assert.equal(report.summary.pendingBranches,1);
  assert.equal(report.branches[1].deleteEligible,true);assert.equal(report.branches[1].activeContentVerified,false);
  assert.equal(report.branches[0].deleteEligible,false);assert.equal(report.branches[0].retainAsDefault,true);
  assert.equal(f.git("show",f.target+":base.txt"),"accepted product");
  assert.equal(f.git("ls-tree","--name-only",f.target),"base.txt");
  assert.equal(f.git("for-each-ref"),refs);assert.deepEqual(readFileSync(join(f.repo,".git","index")),index);
  assert.equal(f.git("status","--porcelain"),"");
});

test("candidate validation cannot claim deletion readiness even with all parents preserved",t=>{
  const f=fixture(t);f.snapshot.branches[0].sha=f.base;
  f.snapshot.branches.push({name:"integrate/single-main",sha:f.target,protected:false});f.snapshot.branchCount++;
  const report=f.check({candidate:true});
  assert.equal(report.verificationPassed,true);assert.equal(report.deleteReady,false);
  assert.ok(report.branches.every(row=>!row.deleteEligible));
  assert.equal(report.dynamicRefs[0].historyPreserved,true);assert.equal(report.dynamicRefs[0].deleteEligible,false);
});

test("a local commit with all history is insufficient when remote main is different",t=>{
  const f=fixture(t);f.snapshot.branches[0].sha=f.base;
  const report=f.check();assert.equal(report.deleteReady,false);assert.equal(report.verificationPassed,false);
  assert.ok(report.issues.some(x=>x.code==="TARGET_NOT_REMOTE_MAIN"));
  assert.throws(()=>f.check({target:"main"}),/full lowercase commit SHA/);
});

test("a candidate must also preserve current remote main",t=>{
  const f=fixture(t),advanced=f.git("commit-tree",f.baseTree,"-p",f.base,"-m","Independent main advancement");
  f.snapshot.branches[0].sha=advanced;
  const report=f.check({candidate:true});
  assert.equal(report.verificationPassed,false);assert.ok(report.issues.some(x=>x.code==="CANDIDATE_MISSES_MAIN"));
});

test("unchanged files do not replace ancestry proof",t=>{
  const f=fixture(t),unrelated=f.git("commit-tree",f.featureTree,"-p",f.base,"-m","Same tree, different commit");
  f.snapshot.branches[0].sha=unrelated;
  const report=f.check({target:unrelated});
  assert.equal(report.historyPreserved,false);assert.equal(report.deleteReady,false);
  assert.ok(report.issues.some(x=>x.code==="HISTORY_NOT_PRESERVED"&&x.branch==="feature/pending"));
});

test("moved branches and newly introduced branches are individually identified",t=>{
  const f=fixture(t);f.snapshot.branches[1].sha=f.base;
  f.snapshot.branches.push({name:"new/unreviewed",sha:f.feature,protected:false});f.snapshot.branchCount++;
  const report=f.check();
  assert.equal(report.deleteReady,false);assert.equal(report.branches[1].remotePresence,"moved");
  assert.equal(report.dynamicRefs[0].historyPreserved,true);assert.equal(report.dynamicRefs[0].deleteEligible,false);
  assert.ok(report.issues.some(x=>x.code==="REMOTE_BRANCH_MOVED"));
  assert.ok(report.issues.some(x=>x.code==="NEW_UNRECORDED_REF"));
});

test("an already removed reference remains recoverable from verified main history",t=>{
  const f=fixture(t);f.snapshot.branches.pop();f.snapshot.branchCount--;
  const report=f.check();
  assert.equal(report.deleteReady,true);assert.equal(report.summary.alreadyAbsent,1);
  assert.equal(report.branches[1].deleteEligible,false);
  assert.equal(report.branches[1].restoreCommand,"git switch -c 'restore/feature/pending' "+f.feature);
});

test("protected and unknown-protection references block final deletion approval",t=>{
  const f=fixture(t);
  for(const value of [true,null]){
    f.snapshot.branches[1].protected=value;
    const report=f.check();assert.equal(report.deleteReady,false);assert.equal(report.branches[1].deleteEligible,false);
    assert.equal(report.branches[0].deleteEligible,false);
  }
});

test("duplicate names, illegal refs, malformed hashes and incomplete snapshots are rejected",t=>{
  const f=fixture(t),copy=x=>structuredClone(x);
  const duplicated=copy(f.snapshot);duplicated.branches[1].name="main";
  assert.throws(()=>f.check({snapshot:duplicated}),/duplicate branch name/);
  const badName=copy(f.manifest);badName.branches[1].name="feature/../unsafe";
  assert.throws(()=>f.check({manifest:badName}),/Invalid branch name/);
  const badSha=copy(f.manifest);badSha.branches[1].sha="--all";
  assert.throws(()=>f.check({manifest:badSha}),/invalid commit SHA/);
  assert.throws(()=>f.check({snapshot:{...f.snapshot,complete:false}}),/complete=true/);
  assert.throws(()=>f.check({snapshot:{...f.snapshot,branchCount:3}}),/branchCount/);
  assert.throws(()=>f.check({snapshot:{...f.snapshot,repository:"other/OpenSha"}}),/repository differs/);
  const absentMain=copy(f.snapshot);absentMain.branches.shift();absentMain.branchCount--;
  assert.throws(()=>f.check({snapshot:absentMain}),/include main/);
});

test("a commit recorded with another tree fails identity checking",t=>{
  const f=fixture(t);f.manifest.branches[1].tree=f.baseTree;
  const report=f.check();assert.equal(report.deleteReady,false);
  assert.equal(report.branches[1].objectIdentityVerified,false);
  assert.ok(report.issues.some(x=>x.code==="OBJECT_IDENTITY_MISMATCH"));
});

test("different branch names may share an exact head without duplicating its meaning",t=>{
  const f=fixture(t);
  f.manifest.branches.push({...f.manifest.branches[1],name:"alias/pending"});f.manifest.branchCount++;
  f.snapshot.branches.push({...f.snapshot.branches[1],name:"alias/pending"});f.snapshot.branchCount++;
  assert.equal(f.check().summary.eligibleToDelete,2);
});

test("stale and future snapshots never grant deletion eligibility",t=>{
  const f=fixture(t),captured=Date.parse(f.snapshot.capturedAt);
  for(const now of [captured+31*60_000,captured-2*60_000]){
    const report=f.check({now});assert.equal(report.deleteReady,false);
    assert.ok(report.branches.every(row=>!row.deleteEligible));
  }
});

test("candidate CI can verify a fixed historical snapshot without granting current cleanup approval",t=>{
  const f=fixture(t),captured=Date.parse(f.snapshot.capturedAt);
  f.snapshot.branches[0].sha=f.base;
  const report=f.check({candidate:true,now:captured+365*24*60*60_000});
  assert.equal(report.verificationPassed,true);assert.equal(report.deleteReady,false);
  assert.equal(report.snapshotFresh,false);assert.ok(report.snapshotAgeMinutes>30);
  assert.equal(report.issues.find(x=>x.code==="STALE_SNAPSHOT").blocking,false);
});

test("shallow clones cannot certify preservation",t=>{
  const f=fixture(t);writeFileSync(join(f.repo,".git","shallow"),f.base+"\n");
  const report=f.check();assert.equal(report.deleteReady,false);
  assert.ok(report.issues.some(x=>x.code==="SHALLOW_HISTORY"));
});

test("recovery commands quote valid Git branch names containing shell syntax",t=>{
  const f=fixture(t),name="feature/it's-$literal";
  f.manifest.branches[1].name=name;f.snapshot.branches[1].name=name;
  const report=f.check();assert.equal(report.verificationPassed,true);
  assert.equal(restoreCommand(name,f.feature),"git switch -c 'restore/feature/it'\\''s-$literal' "+f.feature);
});

test("CLI output is machine-readable and candidate success still denies cleanup",t=>{
  const f=fixture(t);f.snapshot.branches[0].sha=f.base;
  const manifest=join(f.repo,"manifest.json"),snapshot=join(f.repo,"remote.json");
  writeFileSync(manifest,JSON.stringify(f.manifest));writeFileSync(snapshot,JSON.stringify(f.snapshot));
  const result=spawnSync(process.execPath,[cli,"--manifest",manifest,"--repo",f.repo,
    "--candidate",f.target,"--remote-refs",snapshot,"--restore","feature/pending"],{encoding:"utf8"});
  assert.equal(result.status,0,result.stderr);const report=JSON.parse(result.stdout);
  assert.equal(report.deleteReady,false);assert.equal(report.requestedRecovery.name,"feature/pending");
  const bad=spawnSync(process.execPath,[cli,"--target","main","--remote-refs",snapshot,
    "--manifest",manifest,"--repo",f.repo],{encoding:"utf8"});
  assert.equal(bad.status,1);assert.equal(JSON.parse(bad.stderr).deleteReady,false);
});

test("an exact explicit maintenance ref can be preserved without a self-referential manifest",t=>{
  const f=fixture(t),name="integrate/single-main";
  f.snapshot.branches.push({name,sha:f.target,protected:false});f.snapshot.branchCount++;
  const report=f.check({maintenanceRefs:[{name,sha:f.target}]});
  assert.equal(report.deleteReady,true);assert.equal(report.summary.maintenanceRefsAccepted,1);
  assert.equal(report.summary.eligibleToDelete,2);
  const extra=report.dynamicRefs[0];assert.equal(extra.explicitMaintenance,true);
  assert.equal(extra.acceptedMaintenance,true);assert.equal(extra.tree,f.baseTree);
  assert.equal(extra.restoreCommand,"git switch -c 'restore/integrate/single-main' "+f.target);
  assert.equal(report.branches.length,2);
});

test("maintenance refs require exact live names and SHAs and cannot override original records",t=>{
  const f=fixture(t),name="integrate/single-main";
  f.snapshot.branches.push({name,sha:f.target,protected:false});f.snapshot.branchCount++;
  const wrong=f.check({maintenanceRefs:[{name,sha:f.base}]});
  assert.equal(wrong.deleteReady,false);assert.equal(wrong.dynamicRefs[0].acceptedMaintenance,false);
  assert.ok(wrong.issues.some(x=>x.code==="MAINTENANCE_SHA_MISMATCH"));
  assert.throws(()=>f.check({maintenanceRefs:[{name:"absent/ref",sha:f.target}]}),/not a live unrecorded ref/);
  assert.throws(()=>f.check({maintenanceRefs:[{name,sha:f.target},{name,sha:f.target}]}),/Duplicate maintenance/);
  assert.throws(()=>f.check({maintenanceRefs:[{name:"feature/pending",sha:f.feature}]}),/cannot exempt a recorded branch/);
  assert.throws(()=>f.check({candidate:true,maintenanceRefs:[{name,sha:f.target}]}),/final remote main/);
});

test("maintenance declarations cannot exempt unpreserved or protected work",t=>{
  const f=fixture(t),name="integrate/single-main";
  f.snapshot.branches.push({name,sha:f.target,protected:false});f.snapshot.branchCount++;
  for(const protectedValue of [true,null]){
    f.snapshot.branches[2].protected=protectedValue;
    const report=f.check({maintenanceRefs:[{name,sha:f.target}]});
    assert.equal(report.deleteReady,false);assert.equal(report.dynamicRefs[0].deleteEligible,false);
  }
  const unpreserved=f.git("commit-tree",f.featureTree,"-p",f.feature,"-m","Later unpreserved work");
  f.snapshot.branches[2]={name,sha:unpreserved,protected:false};
  const report=f.check({maintenanceRefs:[{name,sha:unpreserved}]});
  assert.equal(report.deleteReady,false);assert.equal(report.dynamicRefs[0].historyPreserved,false);
  assert.ok(report.issues.some(x=>x.code==="HISTORY_NOT_PRESERVED"&&x.branch===name));
});

test("an accepted maintenance ref does not waive undeclared refs or a stale main binding",t=>{
  const f=fixture(t),name="integrate/single-main";
  f.snapshot.branches.push({name,sha:f.target,protected:false},{name:"other/new",sha:f.feature,protected:false});
  f.snapshot.branchCount+=2;
  const report=f.check({maintenanceRefs:[{name,sha:f.target}]});
  assert.equal(report.deleteReady,false);assert.equal(report.dynamicRefs[0].acceptedMaintenance,true);
  assert.equal(report.dynamicRefs[1].acceptedMaintenance,false);
  f.snapshot.branches.pop();f.snapshot.branchCount--;f.snapshot.branches[0].sha=f.base;
  const unbound=f.check({maintenanceRefs:[{name,sha:f.target}]});
  assert.equal(unbound.deleteReady,false);assert.equal(unbound.dynamicRefs[0].acceptedMaintenance,false);
});

test("CLI accepts repeated exact maintenance refs and rejects malformed declarations",t=>{
  const f=fixture(t),names=["integrate/one","integrate/two"];
  for(const name of names)f.snapshot.branches.push({name,sha:f.target,protected:false});
  f.snapshot.branchCount+=names.length;
  const manifest=join(f.repo,"manifest.json"),snapshot=join(f.repo,"remote.json");
  writeFileSync(manifest,JSON.stringify(f.manifest));writeFileSync(snapshot,JSON.stringify(f.snapshot));
  const args=[cli,"--manifest",manifest,"--repo",f.repo,"--target",f.target,"--remote-refs",snapshot];
  const result=spawnSync(process.execPath,[...args,...names.flatMap(name=>["--maintenance-ref",name+"="+f.target])],{encoding:"utf8"});
  assert.equal(result.status,0,result.stderr);assert.equal(JSON.parse(result.stdout).deleteReady,true);
  const invalid=spawnSync(process.execPath,[...args,"--maintenance-ref","integrate/one=short"],{encoding:"utf8"});
  assert.equal(invalid.status,1);assert.equal(JSON.parse(invalid.stderr).deleteReady,false);
});

test("missing commits and objects of the wrong type cannot pass identity validation",t=>{
  const f=fixture(t);
  for(const sha of ["f".repeat(40),f.featureTree]){
    f.manifest.branches[1].sha=sha;f.snapshot.branches[1].sha=sha;
    const report=f.check();assert.equal(report.deleteReady,false);
    assert.equal(report.branches[1].objectIdentityVerified,false);
  }
});

test("missing historical blob blocks approval even when every commit and tree remains present",t=>{
  const f=fixture(t),blob=f.git("rev-parse",f.feature+":candidate.txt");
  const path=join(f.repo,".git","objects",blob.slice(0,2),blob.slice(2));
  rmSync(path);
  for(const candidate of [false,true]){
    const report=f.check({candidate});
    assert.ok(report.branches.every(row=>row.objectIdentityVerified&&row.historyPreserved));
    assert.equal(report.objectGraphComplete,false);assert.equal(report.missingObjectCount,1);
    assert.deepEqual(report.missingObjects,[blob]);assert.ok(report.objectCount>0);
    assert.equal(report.verificationPassed,false);assert.equal(report.deleteReady,false);
    assert.ok(report.branches.every(row=>!row.deleteEligible&&row.restoreCommand===null));
    assert.equal(report.issues.find(row=>row.code==="MISSING_REACHABLE_OBJECTS").blocking,true);
  }
});
