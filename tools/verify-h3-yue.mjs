import {execFileSync} from "node:child_process";
const run=(...args)=>execFileSync(process.execPath,args,{stdio:"inherit"});
run("tools/compare-preflight/real-yue.mjs");
run("tools/compare-preflight/legacy52-yue-wire.mjs");
