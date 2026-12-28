// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
const lock=JSON.parse(fs.readFileSync(new URL("./source-lock.json",import.meta.url)));
const root=process.argv[2],verify=process.argv[3]==="--verify-only";assert.ok(root);
const env={...process.env,GIT_NO_LAZY_FETCH:"1"};
const git=(...a)=>execFileSync("git",["-C",root,...a],{env,maxBuffer:32*1024*1024});
const sha=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
if(!verify){fs.mkdirSync(root);git("init","--quiet");git("remote","add","origin","https://github.com/libnoname/noname.git");git("fetch","--quiet","--depth=1","--no-tags","--filter=blob:none","origin",lock.commit);}
assert.equal(lock.commit,"8bacf20aa4be118c50b573678a53b12bf7e34280");assert.equal(lock.tree,"295b698d6407be077fbb1d3b25c6d5237e4f1490");
assert.equal(git("rev-parse",lock.commit+"^{tree}").toString().trim(),lock.tree);
const tree=new Map(git("ls-tree","-r","-z",lock.commit).toString().split("\0").filter(Boolean).map(l=>{const [h,p]=l.split("\t");return [p,h];}));
const allowed=/^(?:apps\/core\/character\/(?:xianding|sixiang)\/[A-Za-z0-9_-]+\.(?:js|ts|json)|apps\/core\/character\/sp2\/card\.js|(?:apps\/core\/noname\/|packages\/(?:fs|jit)\/src\/).+\.(?:js|ts|vue)|(?:apps\/core\/|packages\/(?:fs|jit)\/)?(?:package\.json|pnpm-lock\.yaml|tsconfig\.json)|pnpm-workspace\.yaml|apps\/core\/(?:noname\.js|vite\.config\.ts)|packages\/(?:fs|jit)\/tsup\.config\.ts)$/;
for(const f of lock.files){assert.ok(allowed.test(f.path));assert.equal(tree.get(f.path),f.mode+" blob "+f.blob);assert.equal(f.mode,"100644");}
const blobs=[...new Set(lock.files.map(f=>f.blob))].sort();
if(!verify){
 for(let i=0;i<blobs.length;i+=32)git("fetch","--quiet","--no-tags","--no-filter","origin",...blobs.slice(i,i+32));
 for(const f of lock.files){const b=git("cat-file","blob",f.blob);assert.equal(sha(b),f.blob);const to=path.join(root,f.path);fs.mkdirSync(path.dirname(to),{recursive:true});fs.writeFileSync(to,b,{flag:"wx"});}
}
const actual=git("cat-file","--batch-all-objects","--batch-check=%(objecttype) %(objectname)").toString().split("\n").filter(l=>l.startsWith("blob ")).map(l=>l.slice(5)).sort();
assert.deepEqual(actual,blobs,"exact source-only stored objects");
for(const f of lock.files)assert.equal(sha(fs.readFileSync(path.join(root,f.path))),f.blob,"upstream source changed "+f.path);
console.log(JSON.stringify({commit:lock.commit,tree:lock.tree,sourcePaths:lock.files.length,sourceBlobs:blobs.length,checkout:false}));
