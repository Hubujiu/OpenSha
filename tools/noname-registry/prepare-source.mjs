// Fetch only the audited metadata blobs, never a working tree or any media.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import { sourcePaths, PIN, TREE } from "./import.mjs";
const dir=process.argv[2];assert.ok(dir,"provide a fresh throwaway Git directory");mkdirSync(dir,{recursive:false});
const git=(...args)=>execFileSync("git",["-C",dir,...args],{encoding:"utf8",maxBuffer:32*1024*1024});
git("init","--quiet");git("remote","add","origin","https://github.com/libnoname/noname.git");
git("fetch","--quiet","--depth=1","--no-tags","--filter=blob:none","origin",PIN);
assert.equal(git("rev-parse",PIN+"^{tree}").trim(),TREE);
const manifest=JSON.parse(readFileSync(new URL("./source-manifest.json",import.meta.url)));
const paths=sourcePaths(dir);
assert.deepEqual([...paths],[...manifest.sources.map(s=>[s.path,s.blob])]);
const blobs=[...new Set(paths.values())];
for(let i=0;i<blobs.length;i+=32)git("fetch","--quiet","--no-tags","--no-filter","origin",...blobs.slice(i,i+32));
const fetched=git("cat-file","--batch-all-objects","--batch-check=%(objecttype) %(objectname)").trim().split("\n").filter(x=>x.startsWith("blob ")).map(x=>x.slice(5)).sort();
assert.deepEqual(fetched,blobs.sort(),"no additional source objects (including media) may be downloaded");
console.log(JSON.stringify({commit:PIN,tree:TREE,metadataBlobs:blobs.length,checkout:false}));
