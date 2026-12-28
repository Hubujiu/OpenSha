// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
export const lock=JSON.parse(fs.readFileSync(new URL("./source-lock.json",import.meta.url)));
const sha=(name,b)=>createHash(name).update(b).digest("hex");
export const digest=b=>sha("sha256",b);
export function git(repo,...args){return execFileSync("git",["-C",repo,...args],{maxBuffer:32*1024*1024,env:{...process.env,GIT_NO_LAZY_FETCH:"1"}});}
export function load(repo,source){
 assert.equal(git(repo,"rev-parse",lock.commit+"^{tree}").toString().trim(),lock.tree);
 const paths=new Map(git(repo,"ls-tree","-r","-z",lock.commit).toString().split("\0").filter(Boolean).map(l=>{const [h,p]=l.split("\t");return [p,h];}));
 const files=new Map();
 for(const f of lock.files){
  assert.equal(paths.get(f.path),"100644 blob "+f.blob);
  const bytes=source?fs.readFileSync(path.join(source,f.path)):git(repo,"cat-file","blob",f.blob);
  assert.equal(sha("sha1",Buffer.concat([Buffer.from("blob "+bytes.length+"\0"),bytes])),f.blob);
  assert.equal(digest(bytes),f.sha256);files.set(f.path,bytes.toString("utf8"));
 }
 const fragments=new Map(lock.fragments.map(f=>{const text=files.get(f.path).split("\n").slice(f.start-1,f.end).join("\n");assert.equal(digest(text),f.sha256);return [f.id,text];}));
 return {files,fragments};
}
