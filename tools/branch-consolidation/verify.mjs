import {execFileSync} from "node:child_process";

const shaPattern=/^[0-9a-f]{40}$/;
const dispositions=new Set(["integrated","equivalent","archived-pending","historical"]);
function requireValue(condition,message){if(!condition)throw Error(message);}
function git(repo,args,input){
  return execFileSync("git",["-C",repo,...args],{
    input,encoding:"utf8",maxBuffer:128*1024*1024,timeout:60_000,windowsHide:true,
    env:{...process.env,GIT_NO_LAZY_FETCH:"1",GIT_TERMINAL_PROMPT:"0"}
  });
}
function validName(repo,name){
  requireValue(typeof name==="string"&&name.length>0&&name!=="HEAD"&&!name.startsWith("-"),"Invalid branch name");
  try{git(repo,["check-ref-format","refs/heads/"+name]);}
  catch{throw Error("Invalid branch name: "+JSON.stringify(name));}
}
function validateRows(repo,rows,kind){
  requireValue(Array.isArray(rows)&&rows.length>0,kind+" must contain a nonempty branches array");
  const byName=new Map();
  for(const row of rows){
    requireValue(row&&typeof row==="object",kind+" contains an invalid branch record");
    validName(repo,row.name);
    requireValue(!byName.has(row.name),kind+" contains duplicate branch name: "+row.name);
    requireValue(shaPattern.test(row.sha),kind+" contains invalid commit SHA for "+row.name);
    if(kind==="Manifest"){
      requireValue(shaPattern.test(row.tree),"Manifest contains invalid tree SHA for "+row.name);
      requireValue(dispositions.has(row.disposition),"Manifest contains invalid disposition for "+row.name);
      requireValue(row.decisionIds===undefined||(Array.isArray(row.decisionIds)&&row.decisionIds.every(x=>typeof x==="string"&&x.length>0)),"Invalid decisionIds for "+row.name);
      requireValue(row.disposition!=="archived-pending"||row.decisionIds?.length>0,"Pending branch needs a decision reference: "+row.name);
    }else requireValue(row.protected===null||typeof row.protected==="boolean","Remote snapshot needs explicit protection state for "+row.name);
    byName.set(row.name,row);
  }
  return byName;
}
function commitObjects(repo,shas){
  const wanted=[...new Set(shas)],input=wanted.join("\n")+"\n";
  const output=Buffer.from(execFileSync("git",["-C",repo,"cat-file","--batch"],{
    input,maxBuffer:128*1024*1024,timeout:60_000,windowsHide:true,
    env:{...process.env,GIT_NO_LAZY_FETCH:"1",GIT_TERMINAL_PROMPT:"0"}
  }));
  const result=new Map();let position=0;
  for(const sha of wanted){
    const end=output.indexOf(10,position);
    requireValue(end>=position,"Incomplete Git object response");
    const header=output.subarray(position,end).toString("utf8").split(" ");position=end+1;
    requireValue(header[0]===sha,"Unexpected Git object identity");
    if(header[1]==="missing"){result.set(sha,{type:"missing",tree:null});continue;}
    const size=Number(header[2]);
    requireValue(Number.isSafeInteger(size)&&size>=0&&position+size<output.length,"Invalid Git object size");
    const body=output.subarray(position,position+size);position+=size+1;
    result.set(sha,{type:header[1],tree:header[1]==="commit"?body.toString("utf8").match(/^tree ([a-f0-9]{40})\n/)?.[1]??null:null});
  }
  return result;
}
function shellQuote(value){return "'"+value.replaceAll("'","'\\''")+"'";}
export function restoreCommand(name,sha){
  requireValue(shaPattern.test(sha),"Recovery requires a full commit SHA");
  return "git switch -c "+shellQuote("restore/"+name)+" "+sha;
}
function remoteRepository(url){
  const ssh=url.match(/^git@github\.com:([^/]+\/[^/]+?)(?:\.git)?$/);
  if(ssh)return ssh[1];
  try{
    const value=new URL(url);
    if(value.hostname!=="github.com")return null;
    return value.pathname.replace(/^\//,"").replace(/\.git$/,"").replace(/\/$/,"");
  }catch{return null;}
}
export function readRemoteRefs(repo,remote,repository,defaultBranch="main"){
  let url=remote;
  if(!remote.includes(":")&&!remote.includes("/"))url=git(repo,["remote","get-url",remote]).trim();
  requireValue(remoteRepository(url)===repository,"Remote URL does not identify the manifest GitHub repository");
  const text=git(repo,["ls-remote","--heads",remote]);
  const branches=text.trim().split(/\r?\n/).filter(Boolean).map(line=>{
    const match=line.match(/^([0-9a-f]{40})\trefs\/heads\/(.+)$/);
    requireValue(match,"Unexpected ls-remote output");
    return {name:match[2],sha:match[1],protected:null};
  });
  return {schema:"opensha.remote-refs/v1",repository,defaultBranch,capturedAt:new Date().toISOString(),
    complete:true,branchCount:branches.length,source:"git-ls-remote",branches};
}

export function audit({manifest,snapshot,repo=process.cwd(),target,candidate=false,maxAgeMinutes=30,maintenanceRefs=[],now=Date.now()}){
  requireValue(shaPattern.test(target),"Target must be a full lowercase commit SHA, not a local branch name");
  requireValue(manifest?.schema==="opensha.branch-consolidation/v1","Unsupported manifest schema");
  requireValue(snapshot?.schema==="opensha.remote-refs/v1","Unsupported remote snapshot schema");
  requireValue(typeof manifest.repository==="string"&&/^[\w.-]+\/[\w.-]+$/.test(manifest.repository),"Invalid manifest repository");
  requireValue(snapshot.repository===manifest.repository,"Remote snapshot repository differs from manifest");
  requireValue(manifest.defaultBranch==="main"&&snapshot.defaultBranch==="main","This consolidation must retain main as the default branch");
  requireValue(shaPattern.test(manifest.baseMain),"Manifest needs a full baseMain SHA");
  requireValue(Number.isFinite(Date.parse(manifest.capturedAt)),"Manifest needs a valid capturedAt timestamp");
  requireValue(snapshot.complete===true,"Remote snapshot must explicitly declare complete=true after all pages were read");
  requireValue(Number.isSafeInteger(snapshot.branchCount)&&snapshot.branchCount===snapshot.branches?.length,"Remote snapshot branchCount is incomplete or inconsistent");
  if(manifest.branchCount!==undefined)requireValue(manifest.branchCount===manifest.branches?.length,"Manifest branchCount is inconsistent");
  requireValue(Number.isFinite(maxAgeMinutes)&&maxAgeMinutes>0,"Snapshot age limit must be positive");
  const captured=Date.parse(snapshot.capturedAt);
  requireValue(Number.isFinite(captured),"Remote snapshot needs a valid capturedAt timestamp");
  const declared=validateRows(repo,manifest.branches,"Manifest"),current=validateRows(repo,snapshot.branches,"Remote snapshot");
  requireValue(declared.get("main")?.sha===manifest.baseMain,"Manifest main record does not match baseMain");
  requireValue(current.has("main"),"Complete remote snapshot must include main");
  requireValue(Array.isArray(maintenanceRefs),"Maintenance declarations must be an array");
  requireValue(!candidate||maintenanceRefs.length===0,"Maintenance declarations require final remote main verification");
  const maintenance=new Map();
  for(const row of maintenanceRefs){
    requireValue(row&&typeof row==="object","Invalid maintenance declaration");validName(repo,row.name);
    requireValue(shaPattern.test(row.sha),"Maintenance declarations require full commit SHAs");
    requireValue(!maintenance.has(row.name),"Duplicate maintenance declaration: "+row.name);
    requireValue(!declared.has(row.name),"Maintenance declarations cannot exempt a recorded branch: "+row.name);
    requireValue(current.has(row.name),"Maintenance declaration is not a live unrecorded ref: "+row.name);
    maintenance.set(row.name,row.sha);
  }
  const remoteMain=current.get("main").sha,issues=[];
  if(captured>now+60_000)issues.push({code:"FUTURE_SNAPSHOT",message:"Remote snapshot timestamp is in the future"});
  if(now-captured>maxAgeMinutes*60_000)issues.push({code:"STALE_SNAPSHOT",message:"Remote snapshot exceeds the configured age limit"});
  if(!candidate&&remoteMain!==target)issues.push({code:"TARGET_NOT_REMOTE_MAIN",message:"Target SHA differs from the supplied remote main SHA"});
  const shallow=git(repo,["rev-parse","--is-shallow-repository"]).trim()==="true";
  if(shallow)issues.push({code:"SHALLOW_HISTORY",message:"A shallow clone cannot certify complete historical reachability"});
  const objects=commitObjects(repo,[target,...manifest.branches.map(x=>x.sha),...snapshot.branches.map(x=>x.sha)]);
  requireValue(objects.get(target)?.type==="commit","Audited target is not an available commit object");
  const treeShas=[...new Set([...objects.values()].map(object=>object.tree).filter(Boolean))];
  const treeTypes=new Map(git(repo,["cat-file","--batch-check"],treeShas.join("\n")+"\n")
    .trim().split(/\r?\n/).map(line=>line.split(" ").slice(0,2)));
  requireValue(treeTypes.get(objects.get(target).tree)==="tree","Audited target tree is unavailable");
  const reachable=new Set(git(repo,["rev-list",target]).trim().split(/\r?\n/).filter(Boolean));
  const objectLines=git(repo,["rev-list","--objects","--no-object-names","--missing=print",target])
    .trim().split(/\r?\n/).filter(Boolean);
  requireValue(objectLines.every(line=>/^\??[0-9a-f]{40}$/.test(line)),"Unexpected reachable-object response");
  const missingObjects=objectLines.filter(line=>line.startsWith("?")).map(line=>line.slice(1));
  const objectCount=objectLines.length-missingObjects.length,objectGraphComplete=missingObjects.length===0;
  if(!objectGraphComplete)issues.push({code:"MISSING_REACHABLE_OBJECTS",missingObjectCount:missingObjects.length,
    message:"The target history references unavailable objects; commit ancestry alone cannot certify recovery"});
  if(candidate&&!reachable.has(remoteMain))issues.push({code:"CANDIDATE_MISSES_MAIN",message:"Candidate does not contain the current remote main history"});
  const branches=manifest.branches.map(row=>{
    const object=objects.get(row.sha),present=current.get(row.name),identity=object?.type==="commit"&&object.tree===row.tree&&treeTypes.get(row.tree)==="tree";
    const history=identity&&reachable.has(row.sha),reasons=[];
    if(!identity)reasons.push("OBJECT_IDENTITY_MISMATCH");
    else if(!history)reasons.push("HISTORY_NOT_PRESERVED");
    const presence=present?(present.sha===row.sha?"present":row.name==="main"?"advanced-main":"moved"):"absent";
    if(row.name==="main")reasons.push("RETAIN_DEFAULT_BRANCH");
    else if(!present)reasons.push("ALREADY_ABSENT");
    else{
      if(present.sha!==row.sha)reasons.push("REMOTE_BRANCH_MOVED");
      if(present.protected===true)reasons.push("PROTECTED_BRANCH");
      if(present.protected===null)reasons.push("PROTECTION_UNKNOWN");
    }
    if(candidate)reasons.push("CANDIDATE_ONLY");
    const fresh=captured<=now+60_000&&now-captured<=maxAgeMinutes*60_000;
    const deleteEligible=!candidate&&!shallow&&objectGraphComplete&&fresh&&remoteMain===target&&reasons.length===0;
    return {name:row.name,sha:row.sha,tree:row.tree,declaredDisposition:row.disposition,
      decisionIds:row.decisionIds??[],objectIdentityVerified:identity,historyPreserved:history,
      activeContentVerified:false,currentSha:present?.sha??null,remotePresence:presence,
      protected:present?.protected??null,retainAsDefault:row.name==="main",deleteEligible,reasons,
      restoreCommand:identity&&history&&objectGraphComplete?restoreCommand(row.name,row.sha):null};
  });
  for(const branch of branches){
    if(!branch.objectIdentityVerified)issues.push({code:"OBJECT_IDENTITY_MISMATCH",branch:branch.name});
    else if(!branch.historyPreserved)issues.push({code:"HISTORY_NOT_PRESERVED",branch:branch.name});
    if(branch.remotePresence==="moved")issues.push({code:"REMOTE_BRANCH_MOVED",branch:branch.name,currentSha:branch.currentSha});
    if(branch.name!=="main"&&branch.remotePresence!=="absent"&&branch.protected!==false)
      issues.push({code:branch.protected?"PROTECTED_BRANCH":"PROTECTION_UNKNOWN",branch:branch.name});
  }
  const dynamicRefs=snapshot.branches.filter(row=>!declared.has(row.name)).map(row=>{
    const object=objects.get(row.sha),valid=object?.type==="commit"&&shaPattern.test(object.tree)&&treeTypes.get(object.tree)==="tree";
    const preserved=valid&&reachable.has(row.sha),explicit=maintenance.has(row.name);
    const exact=explicit&&maintenance.get(row.name)===row.sha,reasons=[];
    if(!explicit)reasons.push("NEW_UNRECORDED_REF");
    else{
      if(!exact)reasons.push("MAINTENANCE_SHA_MISMATCH");
      if(!valid)reasons.push("OBJECT_IDENTITY_MISMATCH");
      else if(!preserved)reasons.push("HISTORY_NOT_PRESERVED");
      if(row.protected!==false)reasons.push(row.protected?"PROTECTED_BRANCH":"PROTECTION_UNKNOWN");
      if(remoteMain!==target)reasons.push("TARGET_NOT_REMOTE_MAIN");
    }
    const accepted=explicit&&objectGraphComplete&&reasons.length===0;
    const eligible=accepted&&!candidate&&!shallow&&captured<=now+60_000&&now-captured<=maxAgeMinutes*60_000;
    return {name:row.name,sha:row.sha,tree:valid?object.tree:null,protected:row.protected,
      objectIdentityVerified:valid,historyPreserved:preserved,explicitMaintenance:explicit,
      declaredMaintenanceSha:maintenance.get(row.name)??null,acceptedMaintenance:accepted,deleteEligible:eligible,
      reasons,restoreCommand:explicit&&exact&&valid&&preserved&&objectGraphComplete?restoreCommand(row.name,row.sha):null};
  });
  for(const branch of dynamicRefs)for(const code of branch.reasons)
    issues.push({code,branch:branch.name,historyPreserved:branch.historyPreserved});
  const historyPreserved=branches.every(row=>row.historyPreserved);
  for(const issue of issues)issue.blocking=!(candidate&&(
    issue.code==="PROTECTED_BRANCH"||issue.code==="PROTECTION_UNKNOWN"||
    issue.code==="STALE_SNAPSHOT"||issue.code==="FUTURE_SNAPSHOT"||
    (issue.code==="NEW_UNRECORDED_REF"&&issue.historyPreserved)));
  const verificationPassed=historyPreserved&&!issues.some(issue=>issue.blocking);
  return {schema:"opensha.branch-consolidation-report/v1",repository:manifest.repository,
    mode:candidate?"candidate":"remote-main",target,remoteMain,snapshotCapturedAt:snapshot.capturedAt,
    snapshotAgeMinutes:(now-captured)/60_000,snapshotFresh:captured<=now+60_000&&now-captured<=maxAgeMinutes*60_000,
    snapshotSource:snapshot.source??"provided-snapshot",snapshotComplete:true,verificationPassed,
    historyPreserved,objectGraphComplete,objectCount,missingObjectCount:missingObjects.length,missingObjects,
    deleteReady:!candidate&&verificationPassed,
    runtimeAcceptance:"not-assessed",summary:{recordedBranches:branches.length,
      preservedBranches:branches.filter(row=>row.historyPreserved).length,
      remoteBranches:snapshot.branches.length,alreadyAbsent:branches.filter(row=>row.remotePresence==="absent").length,
      eligibleToDelete:[...branches,...dynamicRefs].filter(row=>row.deleteEligible).length,newRefs:dynamicRefs.length,
      maintenanceRefsAccepted:dynamicRefs.filter(row=>row.acceptedMaintenance).length,
      pendingBranches:branches.filter(row=>row.declaredDisposition==="archived-pending").length},
    issues,branches,dynamicRefs};
}
