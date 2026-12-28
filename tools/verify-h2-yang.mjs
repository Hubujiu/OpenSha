import {execFileSync} from "node:child_process";
const run=(...args)=>execFileSync(process.execPath,args,{stdio:"inherit"});
run("tools/compare-preflight/probe.mjs");
run("tools/compare-preflight/real-action.mjs");
run("tools/compare-preflight/real-borrow.mjs");
run("tools/compare-preflight/real-borrow.mjs","--seed2");
run("tools/compare-preflight/real-borrow.mjs","--seed12");
run("tools/compare-preflight/real-borrow.mjs","--seed-lightning");
run("tools/compare-preflight/legacy49-wire.mjs");
