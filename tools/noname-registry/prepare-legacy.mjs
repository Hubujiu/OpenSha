// Historical OpenSha IDs are separate and never imported as accepted heroes.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync,writeFileSync } from "node:fs";
import { LEGACY_SOURCE as source,sha256 } from "./import.mjs";
const [dir,file]=process.argv.slice(2);assert.ok(dir&&file);
mkdirSync(dir,{recursive:false});
const git=(...args)=>execFileSync("git",["-C",dir,...args],{maxBuffer:8*1024*1024});
git("init","--quiet");git("remote","add","origin",source.repository+".git");
git("fetch","--quiet","--depth=1","--no-tags","--filter=blob:none","origin",source.commit);
assert.equal(git("rev-parse",source.commit+"^{tree}").toString().trim(),source.tree);
assert.equal(git("rev-parse",source.commit+":"+source.path).toString().trim(),source.blob);
git("fetch","--quiet","--no-tags","--no-filter","origin",source.blob);
const blob=git("cat-file","blob",source.blob);assert.equal(sha256(blob),source.sha256);
assert.deepEqual(git("cat-file","--batch-all-objects","--batch-check=%(objecttype) %(objectname)").toString().trim().split("\n").filter(x=>x.startsWith("blob ")),["blob "+source.blob]);
writeFileSync(file,blob,{flag:"wx"});
