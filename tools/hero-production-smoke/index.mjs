// Independent orchestration smoke, never a service adapter or dispatcher.
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join,resolve} from "node:path";
import {spawnSync,execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {dispatchSmoke,pins} from "./dispatch.mjs";
import {reworkSmoke} from "./rework.mjs";
const root=fileURLToPath(new URL("../../",import.meta.url));
function invoke(file,args,expect){
 const r=spawnSync(process.execPath,[resolve(root,file),...args],{cwd:root,encoding:"utf8",timeout:300000,maxBuffer:64*1024*1024});
 if(r.error)throw r.error;assert.equal(r.signal,null,`interrupted ${file}`);assert.equal(r.status,expect,`${file}: ${r.stderr?.slice(0,500)} expected ${expect}`);
 if(expect===2){assert.equal(r.stdout.trim(),"","failure emitted proposal");return {stderr:r.stderr};}
 return {json:JSON.parse(r.stdout),stderr:r.stderr};
}
export function main(argv=[]){
 assert.equal(argv.length,0,"This fixed dry-run smoke accepts no service or dispatch arguments.");
 const status=()=>execFileSync("git",["-C",root,"status","--porcelain=v1","--untracked-files=all"]);
 const before=status();const tmp=mkdtempSync(join(tmpdir(),"opensha-production-smoke-"));
 try{
  const dispatch=dispatchSmoke(root,tmp,invoke),rework=reworkSmoke(root,tmp,invoke);
  // A proposal never becomes an acceptance receipt: these are distinct
  // stages, using the same exact version keys but independently bound bytes.
  assert.equal(dispatch.summary.actualDispatch,0);assert.equal(rework.summary.complete,0);assert.equal(rework.summary.ready,0);
  const done=new Set(Object.values(rework.rows).flat().filter(x=>x.status==="complete").map(x=>x.versionKey));assert.equal(done.size,0);
  assert.ok(status().equals(before),"dry-run mutated repository status");
  const report={schema:"opensha-production-smoke/1",kind:"offline-dry-run-no-writes-no-sends",sourceRefs:pins,service:{called:false,actualAdmission:"not-queried",actualDispatch:0,claimsWritten:0,mediaFetched:0,producerPassAuthority:false},dispatch,rework};
  console.log(JSON.stringify(report,null,2));return report;
 }finally{rmSync(tmp,{recursive:true,force:true});}
}
if(import.meta.main){try{main(process.argv.slice(2));}catch(e){console.error(e.stack??String(e));process.exitCode=1;}}
