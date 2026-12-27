// Narrow, read-only recognizer for reviewed Windows OpenSha targeted workflows.
// Not a general YAML/PowerShell parser; any new syntax needs independent review.
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {createHash} from "node:crypto";
const full=/^[0-9a-f]{40}$/,digest=/^[0-9a-f]{64}$/;
const checkout="actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1";
const setup="actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce";
const nodeVersion="24.22.3",exitCheck="if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }";
const codeDirs=["engine","standard","tools","ui","content","formal","tests","art","style-review"];
const testPath=/^tests\/[A-Za-z0-9_./-]+\.test\.tsx?$/;
const safePath=p=>typeof p==="string"&&/^[A-Za-z0-9_./-]+$/.test(p)&&!p.startsWith("/")&&!p.split("/").some(x=>x===".."||x===".");
const sameSet=(a,b)=>a.length===b.length&&new Set(a).size===a.length&&a.every(x=>b.includes(x));
const sha=x=>createHash("sha256").update(x).digest("hex");
function stripQuotes(s){return /^(["']).*\1$/.test(s)?s.slice(1,-1):s;}
function parse(raw,fail){
  if(typeof raw!=="string"||raw.length>60000||/\t|\r(?!\n)/.test(raw)){fail("WORKFLOW_FORMAT","unsupported encoding");return null;}
  const lines=raw.replace(/\r\n/g,"\n").split("\n"),starts=[];
  for(let i=0;i<lines.length;i++)if(/^      - (uses|name): /.test(lines[i]))starts.push(i);
  if(starts.length<3||lines.filter(x=>/^    steps:$/.test(x)).length!==1||
      lines.filter(x=>/^    runs-on: windows-2025$/.test(x)).length!==1||
      lines.filter(x=>/^  [A-Za-z][\w-]*:$/.test(x)).length!==2||
      !lines.includes("permissions:")||!lines.includes("  contents: read")||
      lines.some(x=>/^\s*(if|continue-on-error|permissions|shell):/.test(x)&&x!=="permissions:")){
    fail("WORKFLOW_FORMAT","only one read-only Windows job with reviewed step shape");return null;
  }
  const head=lines.slice(0,starts[0]);
  const headerPattern=[/^name: .+$/,/^on:$/,/^  push:$/,/^    branches: \['[A-Za-z0-9_./-]+'\]$/,/^    paths: \['\.github\/workflows\/[A-Za-z0-9_.-]+\.yml'\]$/,/^permissions:$/,/^  contents: read$/,/^jobs:$/,/^  [A-Za-z][\w-]*:$/,/^    runs-on: windows-2025$/,/^    timeout-minutes: (?:[1-9]|1\d|2\d)$/,/^    steps:$/];
  if(head.length!==headerPattern.length||!head.every((x,i)=>headerPattern[i].test(x))){fail("WORKFLOW_FORMAT","unrecognized workflow header");return null;}
  const steps=[];
  for(let j=0;j<starts.length;j++){
    const block=lines.slice(starts[j],starts[j+1]??lines.length);while(block.at(-1)==="")block.pop();
    const m=/^      - (uses|name): (.+)$/.exec(block.shift());
    if(m[1]==="uses"){
      if(block.shift()!=="        with:"){fail("STEP_FORMAT","uses requires reviewed with fields");continue;}
      const fields={};let i=0;
      while(i<block.length){
        const f=/^          ([a-z-]+): (.+)$/.exec(block[i++]);
        if(!f||Object.hasOwn(fields,f[1])){fail("STEP_FORMAT","unknown action field");break;}
        if(f[2]==="|"&&f[1]==="sparse-checkout"){
          const paths=[];
          while(i<block.length&&/^            \S/.test(block[i]))paths.push(block[i++].trim());
          if(!paths.length||paths.some(p=>!safePath(p))||new Set(paths).size!==paths.length)fail("SPARSE_UNSUPPORTED","use explicit unique repository paths");
          fields[f[1]]=paths;
        }else fields[f[1]]=stripQuotes(f[2]);
      }
      steps.push({uses:m[2],fields});continue;
    }
    const first=/^        run: (.*)$/.exec(block.shift()??"");
    if(!first){fail("STEP_FORMAT","only reviewed run steps");continue;}
    if(first[1]==="|"){
      if(block.some(x=>!/^          \S|^          +\S|^$/.test(x))){fail("STEP_FORMAT","unknown run fields");continue;}
      steps.push({name:m[2],commands:block.filter(x=>x.trim()).map(x=>x.trim()),inline:false});
    }else{
      if(block.length)fail("STEP_FORMAT","no additional inline run field");
      steps.push({name:m[2],commands:[first[1]],inline:true});
    }
  }
  return steps;
}
export function validateWorkflow(raw,contract,reader){
  const errors=[],fail=(code,detail)=>errors.push({code,detail}),steps=parse(raw,fail);
  const result={schema:"opensha-targeted-preflight-config/1",passed:false,qualification:"configuration-only; never a code/proof, acceptance or dispatch result",checkout:contract.checkout,errors};
  if(!steps)return result;
  const [a,b,...runs]=steps;
  if(a?.uses!==checkout||b?.uses!==setup||runs.some(x=>x.uses))fail("ACTION_PIN","reviewed pinned checkout and setup-node only");
  if(!full.test(contract.checkout??"")||a?.fields?.ref!==contract.checkout||a.fields["persist-credentials"]!=="false"||a.fields["fetch-depth"]!=="1"||
    Object.keys(a.fields).some(x=>!["ref","fetch-depth","persist-credentials","sparse-checkout"].includes(x)))fail("CHECKOUT_PIN","exact independently approved commit, no credentials");
  if(!b||b.fields["node-version"]!==nodeVersion||b.fields["package-manager-cache"]!=="false"||
    !sameSet(Object.keys(b.fields),["node-version","package-manager-cache"]))fail("NODE_PIN","exact Node/toolchain setup required");
  const sparse=a?.fields?.["sparse-checkout"];
  const covers=p=>sparse===undefined||Array.isArray(sparse)&&sparse.some(d=>p===d||p.startsWith(d+"/"));
  const readPin=(path,blob)=>{
    if(!safePath(path)||!full.test(blob))return fail("SOURCE_PIN","missing exact source blob "+path);
    try{const actual=reader(contract.checkout,path);if(actual.blob!==blob)fail("SOURCE_PIN","pinned source differs "+path);return actual.content;}
    catch{fail("SOURCE_PIN","pinned source missing "+path);}
  };
  for(const f of contract.files??[])readPin(f.path,f.blob);
  const commands=runs.flatMap(x=>x.commands??[]);
  const required=contract.requiredCommands??[];
  for(const c of required)if(commands.filter(x=>x===c).length!==1)fail("MISSING_COMMAND","required exact command: "+c);
  let codeAt=-1,proofAt=-1,checkAt=-1,buildAt=-1,auditAt=-1;
  let counter=0,testFiles=[],drivers=[];
  for(const run of runs){
    let loop=null;
    for(let i=0;i<run.commands.length;i++,counter++){
      const x=run.commands[i],next=run.commands[i+1];
      if(/continue-on-error|set \+e|\|\|\s*true|exit\s+0\b|SilentlyContinue|\$\{\{/.test(x)){fail("FAILURE_BYPASS",x.slice(0,120));continue;}
      let critical=false;
      if(x==="./tools/ci/install.ps1 -Job code"){codeAt=counter;critical=true;}
      else if(x==="./tools/ci/install.ps1 -Job proof"){proofAt=counter;critical=true;}
      else if(/^nsh(?:\.exe)? check$/.test(x)){checkAt=counter;critical=true;}
      else if(/^nsh(?:\.exe)? test\b/.test(x)){
        critical=true;
        const args=x.replace(/^nsh(?:\.exe)? test\s*/,"").split(/\s+/).filter(Boolean);
        const positional=[];
        for(let k=0;k<args.length;k++){
          if(args[k]==="--jobs"&&/^[1-9]\d?$/.test(args[k+1]??""))k++;
          else if(args[k].startsWith("-"))fail("NSH_TEST_ARGUMENT","unknown or malformed option "+args[k]);
          else positional.push(args[k]);
        }
        if(positional.length>1)fail("NSH_TEST_MULTIPLE_PATHS","NSH accepts at most one positional test file");
        if(positional.length!==1)fail("NSH_TEST_PATH","explicit one file needed for targeted scope");
        if(positional[0]==="$file"){
          if(!loop)fail("NSH_TEST_LOOP","file variable only from literal reviewed loop");
          else {testFiles.push(...loop.files);loop.used++;}
        }else if(testPath.test(positional[0]??""))testFiles.push(positional[0]);
        else fail("NSH_TEST_PATH","unrecognized test path");
      }else if(/^lake(?:\.exe)? build$/.test(x)){buildAt=counter;critical=true;}
      else if(/^lake(?:\.exe)? env lean Audit\.lean$/.test(x)){auditAt=counter;critical=true;}
      else if(/^node (?:--experimental-strip-types )?tools\/[A-Za-z0-9_./-]+\.mjs(?: --host)?$/.test(x)){
        critical=true;const path=x.match(/tools\/[A-Za-z0-9_./-]+\.mjs/)[0];
        const spec=(contract.drivers??[]).find(d=>d.path===path);
        if(!spec)fail("DRIVER_UNDECLARED","review exact driver and its dependencies "+path);
        else{
          drivers.push(x);const body=readPin(path,spec.blob);
          if(!covers(path))fail("SPARSE_DRIVER_REQUIRED",path);
          if(typeof body==="string"){
            const found=[...body.matchAll(/readFileSync\(resolve\(root,"(docs\/[^"]+\.json)"\)/g)].map(m=>m[1]);
            for(const dep of found)if(!spec.requires.some(d=>d.path===dep))fail("DRIVER_DEPENDENCY_UNDECLARED",dep);
          }
          for(const dep of spec.requires){readPin(dep.path,dep.blob);if(!covers(dep.path))fail("SPARSE_HOST_RECEIPT_REQUIRED",dep.path);}
        }
      }else if(x==="git diff --exit-code HEAD"){critical=true;}
      else if((contract.allowedAuxCommands??[]).includes(x)){critical=/^node |^& formal\//.test(x);}
      else if(x===exitCheck){continue;}
      else{
        const m=/^foreach \(\$file in @\((("[A-Za-z0-9_./-]+"(?:,"[A-Za-z0-9_./-]+")*))\)\) \{$/.exec(x);
        if(m){if(loop)fail("NSH_TEST_LOOP","nested loop");const files=JSON.parse("["+m[1]+"]");if(files.some(p=>!testPath.test(p))||new Set(files).size!==files.length)fail("NSH_TEST_LOOP","invalid literal test path set");loop={files,used:0};continue;}
        if(x==="}"&&loop){if(loop.used!==1)fail("NSH_TEST_LOOP","one checked test command in literal loop");loop=null;continue;}
        fail("UNREVIEWED_COMMAND",x.slice(0,120));continue;
      }
      if(critical&&!run.inline&&next!==exitCheck&&i!==run.commands.length-1)fail("FAILURE_PROPAGATION","missing immediately checked exit: "+x.slice(0,120));
    }
    if(loop)fail("NSH_TEST_LOOP","unterminated literal loop");
  }
  if(codeAt<0||checkAt<=codeAt||proofAt<0||buildAt<=proofAt||auditAt<=buildAt)fail("TOOLCHAIN_ORDER","install code before check, proof before build and audit");
  for(const f of codeDirs)if(!covers(f))fail("SPARSE_CODE_REQUIRED",f);
  if(!sameSet(testFiles,contract.testFiles??[]))fail("TEST_SCOPE_MISMATCH","actual targeted tests differ from reviewed plan");
  for(const f of testFiles)if(!covers(f))fail("SPARSE_TEST_REQUIRED",f);
  if(!sameSet(drivers,contract.driverCommands??[]))fail("DRIVER_SCOPE_MISMATCH","actual driver invocations differ");
  if(commands.at(-1)!=="git diff --exit-code HEAD")fail("SOURCE_TREE_CHECK","final source tree check required");
  result.passed=errors.length===0;result.actual={testFiles,drivers,sparse:sparse??null};return result;
}
export function gitReader(root){
  return (ref,path)=>{
    if(!full.test(ref)||!safePath(path))throw Error("unapproved ref/path");
    const go=args=>execFileSync("git",["-C",root,...args],{maxBuffer:2*1024*1024});
    return {blob:go(["rev-parse",ref+":"+path]).toString().trim(),content:go(["show",ref+":"+path]).toString("utf8")};
  }
}
if(import.meta.url===pathToFileURL(process.argv[1]??"").href){
 try{
  const [root,ref,path,contractPath,expectedSha]=process.argv.slice(2);
  if(!full.test(ref??"")||!safePath(path)||!digest.test(expectedSha??""))throw Error("explicit fixed workflow and independently trusted contract digest required");
  const bytes=readFileSync(contractPath);if(sha(bytes)!==expectedSha)throw Error("contract SHA mismatch");
  const reader=gitReader(root),contract=JSON.parse(bytes),workflow=reader(ref,path);
  const report=validateWorkflow(workflow.content,contract,reader);console.log(JSON.stringify({...report,workflow:{ref,path,blob:workflow.blob},contractSha256:expectedSha},null,2));
  if(!report.passed)process.exitCode=2;
 }catch(e){console.error(String(e.message).slice(0,180));process.exitCode=2;}
}
