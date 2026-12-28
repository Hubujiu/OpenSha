import {readFileSync} from "node:fs";
import {audit,readRemoteRefs,restoreCommand} from "./verify.mjs";

const usage=`Usage:
  node tools/branch-consolidation/index.mjs --target <full-main-sha> --remote-refs <json>
  node tools/branch-consolidation/index.mjs --candidate <full-candidate-sha> --remote-refs <json>
  node tools/branch-consolidation/index.mjs --target <full-main-sha> --remote origin

Options:
  --manifest <json>       Default: docs/consolidation/branches.json
  --repo <directory>      Default: current directory
  --max-age-minutes <n>   Snapshot age limit; default: 30
  --restore <branch>      Print a recovery command after verifying the audit
  --maintenance-ref <name=full-sha>  Explicit new integration ref; repeatable
  --help                 Show this help

Read-only: never creates, updates or deletes a Git ref. The JSON report describes
history preservation at the supplied snapshot, not runtime feature acceptance.
Candidate mode always reports deleteReady=false. A live ls-remote read cannot
verify branch protection and therefore cannot grant final deletion eligibility.`;

function options(args){
  const values={manifest:"docs/consolidation/branches.json",repo:process.cwd(),maxAgeMinutes:30,maintenanceRefs:[]};
  const allowed=new Map([
    ["--manifest","manifest"],["--repo","repo"],["--target","target"],
    ["--candidate","candidate"],["--remote-refs","remoteRefs"],
    ["--remote","remote"],["--max-age-minutes","maxAgeMinutes"],["--restore","restore"]
  ]);
  const seen=new Set();
  for(let i=0;i<args.length;i++){
    const flag=args[i],key=allowed.get(flag);
    if(flag==="--maintenance-ref"){
      const match=args[++i]?.match(/^(.+)=([a-f0-9]{40})$/);
      if(!match)throw Error("Maintenance refs require NAME=FULL_COMMIT_SHA");
      values.maintenanceRefs.push({name:match[1],sha:match[2]});continue;
    }
    if(!key||seen.has(flag)||i+1===args.length)throw Error("Invalid or repeated option: "+flag);
    seen.add(flag);values[key]=args[++i];
  }
  if(Boolean(values.target)===Boolean(values.candidate))throw Error("Choose exactly one of --target or --candidate with a full commit SHA");
  if(Boolean(values.remoteRefs)===Boolean(values.remote))throw Error("Choose exactly one of --remote-refs or --remote");
  values.maxAgeMinutes=Number(values.maxAgeMinutes);
  if(!Number.isFinite(values.maxAgeMinutes)||values.maxAgeMinutes<=0)throw Error("Snapshot age limit must be positive");
  return values;
}

if(import.meta.main){
  try{
    if(process.argv.slice(2).includes("--help")){console.log(usage);process.exitCode=0;}
    else{
      const opts=options(process.argv.slice(2));
      const manifest=JSON.parse(readFileSync(opts.manifest,"utf8"));
      const snapshot=opts.remoteRefs?JSON.parse(readFileSync(opts.remoteRefs,"utf8")):
        readRemoteRefs(opts.repo,opts.remote,manifest.repository,manifest.defaultBranch);
      const report=audit({manifest,snapshot,repo:opts.repo,target:opts.target??opts.candidate,
        candidate:Boolean(opts.candidate),maxAgeMinutes:opts.maxAgeMinutes,maintenanceRefs:opts.maintenanceRefs});
      if(opts.restore){
        const branch=report.branches.find(item=>item.name===opts.restore);
        if(!branch)throw Error("Branch is absent from the preservation manifest: "+opts.restore);
        if(!report.objectGraphComplete||!branch.objectIdentityVerified||!branch.historyPreserved)throw Error("Recovery source is not verified in the audited target history");
        report.requestedRecovery={name:branch.name,command:restoreCommand(branch.name,branch.sha)};
      }
      console.log(JSON.stringify(report,null,2));
      process.exitCode=report.verificationPassed?0:1;
    }
  }catch(error){
    console.error(JSON.stringify({schema:"opensha.branch-consolidation-report/v1",verificationPassed:false,
      deleteReady:false,error:error.message},null,2));
    process.exitCode=1;
  }
}
