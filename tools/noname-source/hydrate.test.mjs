// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import {execFileSync} from "node:child_process";
import {hydrate,verifyView} from "./hydrate.mjs";
const lock=JSON.parse(fs.readFileSync(new URL("./source-lock.json",import.meta.url)));
const profiles=Object.keys(lock.profiles);
const cache=process.env.NONAME_SHARED_CACHE;
test("reject invalid path and version before any source retrieval",()=>{
 const dir=path.join(os.tmpdir(),"noname-invalid-"+process.pid);
 for(const m of [{...lock,commit:"0".repeat(40)},{...lock,files:[...lock.files,{path:"apps/core/audio/skill/a.mp3",blob:"0".repeat(40),consumers:["media"]}]}]){
  assert.throws(()=>hydrate(dir,profiles,{lock:m}));assert.equal(fs.existsSync(dir),false);
 }
});
test("real pinned source cold/hot, incremental and every unique blob tamper",{skip:!cache},()=>{
 const initial=hydrate(cache,["registry"]),all=hydrate(cache,profiles),warm=hydrate(cache,profiles,{verifyOnly:true});
 assert.equal(initial.downloadedBlobs,94);
 assert.equal(all.downloadedBlobs,123);
 assert.equal(all.cachedBlobs,217);
 assert.equal(all.paths,232);
 assert.equal(warm.downloadedBlobs,0);
 assert.equal(warm.seal,all.seal);
 console.log(JSON.stringify({initial,all,warm}));
 const seen=new Set();
 for(const f of lock.files){
  if(seen.has(f.blob))continue;seen.add(f.blob);
  const p=path.join(all.source,f.path),bytes=fs.readFileSync(p),changed=Buffer.from(bytes);
  if(changed.length)changed[0]^=1;
  fs.chmodSync(p,0o644);fs.writeFileSync(p,changed.length?changed:Buffer.from([1]));fs.chmodSync(p,0o444);
  try{assert.throws(()=>verifyView(all.source,lock.files),/source blob mismatch/);}
  finally{fs.chmodSync(p,0o644);fs.writeFileSync(p,bytes);fs.chmodSync(p,0o444);}
 }
 assert.equal(seen.size,217);verifyView(all.source,lock.files);
 const first=lock.files[0],p=path.join(all.source,first.path),d=path.dirname(p);
 const originalBytes=fs.readFileSync(p);fs.chmodSync(d,0o755);fs.unlinkSync(p);fs.chmodSync(d,0o555);
 try{assert.throws(()=>hydrate(cache,profiles,{verifyOnly:true}),/missing source path/);}
 finally{fs.chmodSync(d,0o755);fs.writeFileSync(p,originalBytes,{flag:"wx",mode:0o444});fs.chmodSync(d,0o555);}
 fs.chmodSync(d,0o755);const extra=path.join(d,"UNLISTED.txt");fs.writeFileSync(extra,"inert pollution",{flag:"wx",mode:0o444});fs.chmodSync(d,0o555);
 try{assert.throws(()=>hydrate(cache,profiles,{verifyOnly:true}),/extra source view path/);}
 finally{fs.chmodSync(d,0o755);fs.unlinkSync(extra);fs.chmodSync(d,0o555);}
 const stray=execFileSync("git",["-C",all.repo,"hash-object","-w","--stdin"],{input:"inert unlisted blob "+process.pid,encoding:"utf8"}).trim();
 const loose=path.join(all.repo,".git","objects",stray.slice(0,2),stray.slice(2));
 try{assert.throws(()=>hydrate(cache,profiles,{verifyOnly:true}),/missing or polluted cache blobs/);}
 finally{fs.unlinkSync(loose);}
 const st=path.join(cache,"state.json"),bytes=fs.readFileSync(st);fs.chmodSync(st,0o644);
 try{
   const original=JSON.parse(bytes);fs.writeFileSync(st,JSON.stringify({...original,commit:"0".repeat(40)}));assert.throws(()=>hydrate(cache,profiles,{verifyOnly:true}));
   fs.writeFileSync(st,JSON.stringify({...original,blobs:original.blobs.slice(1)}));assert.throws(()=>hydrate(cache,profiles,{verifyOnly:true}),/missing or polluted cache blobs/);
 }finally{fs.writeFileSync(st,bytes);fs.chmodSync(st,0o444);}
 assert.equal(hydrate(cache,profiles,{verifyOnly:true}).downloadedBlobs,0);
 console.log("actual unique per-blob tamper rejections: "+seen.size);
});
