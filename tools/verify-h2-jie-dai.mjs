import {execFileSync} from "node:child_process";
const run=(...args)=>execFileSync(process.execPath,args,{stdio:"inherit"});
for(const [seed,policy] of [[1,"accept"],[1,"black"],[13,"black"],[14,"black"],[1,"decline"],[32,"mount"]])run("tools/compare-preflight/real-jie-dai.mjs",String(seed),policy);
run("tools/compare-preflight/legacy51-dai-wire.mjs");
