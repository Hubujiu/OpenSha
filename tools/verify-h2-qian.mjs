import {execFileSync} from "node:child_process";
const run=(...args)=>execFileSync(process.execPath,args,{stdio:"inherit"});
run("tools/compare-preflight/real-qian.mjs");
run("tools/compare-preflight/real-qian.mjs","--foreign-fixed");
run("tools/compare-preflight/real-qian.mjs","--shield-fixed");
run("tools/compare-preflight/real-qian.mjs","--take-fixed");
run("tools/compare-preflight/legacy50-qian-wire.mjs");
