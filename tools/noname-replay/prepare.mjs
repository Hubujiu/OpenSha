// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import fs from "node:fs";
import {execFileSync} from "node:child_process";
import {lock,load,git} from "./source.mjs";
const repo=process.argv[2];assert.ok(repo);fs.mkdirSync(repo,{recursive:false});
const run=(...args)=>execFileSync("git",["-C",repo,...args],{env:{...process.env,GIT_NO_LAZY_FETCH:"1"},maxBuffer:32*1024*1024});
run("init","--quiet");run("remote","add","origin","https://github.com/libnoname/noname.git");
run("fetch","--quiet","--depth=1","--no-tags","--filter=blob:none","origin",lock.commit);
assert.equal(git(repo,"rev-parse",lock.commit+"^{tree}").toString().trim(),lock.tree);
run("fetch","--quiet","--no-tags","--no-filter","origin",...lock.files.map(f=>f.blob));
const blobs=git(repo,"cat-file","--batch-all-objects","--batch-check=%(objecttype) %(objectname)").toString().split("\n").filter(x=>x.startsWith("blob ")).map(x=>x.slice(5)).sort();
assert.deepEqual(blobs,lock.files.map(f=>f.blob).sort());load(repo,null);console.log(JSON.stringify({commit:lock.commit,tree:lock.tree,sourceBlobs:blobs.length,checkout:false}));
