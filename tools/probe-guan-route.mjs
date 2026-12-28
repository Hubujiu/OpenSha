// Exercise the integration diff in an ignored copy, without editing the shared router.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync,copyFileSync} from "node:fs";
import {relative,resolve} from "node:path";
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const git=(...args)=>execFileSync("git",args,{encoding:"utf8"}).trim();
const base="a974ce0072bec155f9eb9a7708ec1d212f9d5c0c";
const patch="docs/tasks/hero-bundles/candidates/guan-route.patch";
const receipt=".nsh/verify/msgs-3120-classic.candidate.json";
const rules="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
const frozen=JSON.parse(readFileSync("docs/tasks/hero-bundles/candidates/msgs-3120-classic.json"));
const run=(cwd,bin,args)=>execFileSync(bin,args,{cwd,stdio:"inherit"});
const read=cwd=>JSON.parse(readFileSync(resolve(cwd,receipt)));
assert.equal(git("rev-parse",base+"^{tree}"),"fd3fa759638cdadf1c810026b269a6912912ae53");
assert.equal(git("diff","--name-only",base,"--","ui","engine","formal","tools/verify-guan.mjs"),"");
mkdirSync(".nsh/verify",{recursive:true});
const dir=mkdtempSync(resolve(".nsh/verify/guan-route-"));
const archive=dir+".tar";
git("archive","--format=tar","--output="+archive,base);
run(dir,"tar",["-xf",archive]);
mkdirSync(resolve(dir,"formal/.lake/build/bin"),{recursive:true});
copyFileSync(rules,resolve(dir,rules));
run(dir,process.execPath,["tools/verify-guan.mjs"]);
const before=read(dir);
assert.deepEqual({...before,commit:frozen.commit},frozen);
const prefix=relative(process.cwd(),dir).replaceAll("\\","/");
git("apply","--no-index","--directory="+prefix,patch);
run(dir,process.platform==="win32"?"nsh.exe":"nsh",["check"]);
run(dir,process.platform==="win32"?"nsh.exe":"nsh",["test","tests/hero-voice-route.test.ts"]);
run(dir,process.execPath,["tools/verify-guan.mjs"]);
const after=read(dir);
assert.deepEqual(after,{...before,events:before.events.map(e=>({...e,route:"missing"}))});
const changed=after.events.filter((e,i)=>e.route!==before.events[i].route);
assert.deepEqual(changed.map(e=>e.at),[259,261,263,273]);
const report={base,probe:git("rev-parse","HEAD"),patchSha256:hash(readFileSync(patch)),
  patchedRouterSha256:hash(readFileSync(resolve(dir,"ui/hero-voice.ts"))),
  scope:"isolated patch only",saveSha256:after.saveSha256,traceSha256:after.traceSha256,
  moves:after.moves,lean:after.lean,leanRejected:after.leanRejected,
  changed,missing:after.events.length,playback:"pending",accepted:false};
writeFileSync(".nsh/verify/guan-route.json",JSON.stringify(report,null,2)+"\n");
console.log("Qingce: 4 blocked → 4 exact missing routes, 9 total missing, save and trace unchanged");
