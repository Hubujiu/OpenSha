// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { PIN, TREE, sourcePaths } from "./import.mjs";
import { skillPaths } from "./closure.mjs";
const dir=process.argv[2];assert.ok(dir,"provide fresh throwaway Git directory");mkdirSync(dir,{recursive:false});
const git=(...args)=>execFileSync("git",["-C",dir,...args],{encoding:"utf8",maxBuffer:32*1024*1024});
git("init","--quiet");git("remote","add","origin","https://github.com/libnoname/noname.git");
git("fetch","--quiet","--depth=1","--no-tags","--filter=blob:none","origin",PIN);
assert.equal(git("rev-parse",PIN+"^{tree}").trim(),TREE);
const paths=[...sourcePaths(dir),...skillPaths(dir)];
const manifest=JSON.parse(readFileSync(new URL("./closure-manifest.json",import.meta.url)));
assert.deepEqual([...skillPaths(dir)],manifest.sources.map(s=>[s.path,s.blob]));
const blobs=[...new Set(paths.map(x=>x[1]))];
for(let i=0;i<blobs.length;i+=32)git("fetch","--quiet","--no-tags","--no-filter","origin",...blobs.slice(i,i+32));
const fetched=git("cat-file","--batch-all-objects","--batch-check=%(objecttype) %(objectname)").trim().split("\n").filter(x=>x.startsWith("blob ")).map(x=>x.slice(5)).sort();
assert.deepEqual(fetched,blobs.sort(),"only fixed metadata and skill source blobs, no media");
console.log(JSON.stringify({commit:PIN,tree:TREE,sourceBlobs:blobs.length,checkout:false}));
