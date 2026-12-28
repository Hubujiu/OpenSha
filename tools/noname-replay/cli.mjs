// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import fs from "node:fs";
import {execute} from "./replay.mjs";
const [mode,repo,matchPath,receiptPath,output]=process.argv.slice(2);
assert.ok(["record","replay"].includes(mode)&&repo&&matchPath&&receiptPath,"usage: cli.mjs record REPO MATCH.json RECEIPT.json | replay REPO MATCH.json RECEIPT.json REPLAY.json");
const match=JSON.parse(fs.readFileSync(matchPath,"utf8"));
let result;
if(mode==="record"){
 assert.equal(output,undefined);
 result=await execute({repo,match,random:Math.random,clock:Date.now});
 fs.writeFileSync(receiptPath,JSON.stringify(result,null,2)+"\n",{flag:"wx"});
}else{
 assert.ok(output,"new replay output path required");
 const expected=JSON.parse(fs.readFileSync(receiptPath,"utf8"));
 result=await execute({repo,match,expected});
 fs.writeFileSync(output,JSON.stringify(result,null,2)+"\n",{flag:"wx"});
}
console.log(JSON.stringify({digest:result.digest,entries:result.entries.length,scope:result.scope,fullMatchAccepted:result.fullMatchAccepted}));
