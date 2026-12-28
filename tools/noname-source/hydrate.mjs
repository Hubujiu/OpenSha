// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {performance} from "node:perf_hooks";
export const PIN="8bacf20aa4be118c50b573678a53b12bf7e34280",TREE="295b698d6407be077fbb1d3b25c6d5237e4f1490",UPSTREAM="https://github.com/libnoname/noname.git";
const hash=(algorithm,b)=>createHash(algorithm).update(b).digest("hex");
const gitBlob=b=>hash("sha1",Buffer.concat([Buffer.from("blob "+b.length+"\0"),b]));
const json=x=>JSON.stringify(x,null,2)+"\n";
const sorted=x=>[...x].sort(),unique=x=>sorted(new Set(x)),hex=/^[0-9a-f]{40}$/;
const safePath=p=>p==="LICENSE"||/^apps\/core\/(?:character\/[A-Za-z0-9_-]+\/(?:character|translate|skill|index|characterFilter|dynamicTranslate|voices)\.(?:js|ts)|character\/offline\/skill\/[A-Za-z0-9_-]+\.(?:js|ts)|character\/(?:rank|replace)\.js|mode\/(?:identity|versus)\.js|game\/config\.(?:js|json)|noname\/library\/(?:skill|index|element\/character)\.js|noname\/(?:get|game)\/index\.js)$/.test(p);
const fileLock=JSON.parse(fs.readFileSync(new URL("./source-lock.json",import.meta.url)));
function checkLock(lock){
 assert.equal(lock.schema,"opensha-noname-source-lock/1");assert.equal(lock.upstream,UPSTREAM);assert.equal(lock.commit,PIN);assert.equal(lock.tree,TREE);
 assert.ok(Array.isArray(lock.files)&&lock.files.length);
 const seen=new Set(),names=sorted(Object.keys(lock.profiles));
 for(const f of lock.files){assert.ok(safePath(f.path)&&hex.test(f.blob)&&!seen.has(f.path),"unapproved or duplicate path");seen.add(f.path);assert.ok(f.consumers.length&&f.consumers.every(c=>names.includes(c)));assert.equal(f.consumers.length,new Set(f.consumers).size);}
 for(const n of names){const files=lock.files.filter(f=>f.consumers.includes(n));assert.equal(files.length,lock.profiles[n].paths);assert.equal(unique(files.map(f=>f.blob)).length,lock.profiles[n].uniqueBlobs);}
}
function realFile(p){const s=fs.lstatSync(p);assert.ok(s.isFile()&&!s.isSymbolicLink()&&s.nlink===1,"not an ordinary source file: "+p);return s;}
function realDir(p){const s=fs.lstatSync(p);assert.ok(s.isDirectory()&&!s.isSymbolicLink(),"not an ordinary cache directory: "+p);return s;}
function readJSON(p){realFile(p);return JSON.parse(fs.readFileSync(p));}
const transportEnv=Object.fromEntries(Object.entries(process.env).filter(([k])=>/^(?:https?_proxy|all_proxy|no_proxy|SSL_CERT_FILE|SSL_CERT_DIR|CURL_CA_BUNDLE)$/i.test(k)));
const env={...transportEnv,PATH:process.env.PATH,HOME:process.env.HOME,GIT_CONFIG_NOSYSTEM:"1",GIT_CONFIG_GLOBAL:"/dev/null",GIT_NO_LAZY_FETCH:"1",GIT_TERMINAL_PROMPT:"0",LC_ALL:"C"};
// No user-controlled remotes, config includes, alternates, replacement refs, checkout, or executable source.
function runner(repo){return (...args)=>execFileSync("git",["--no-replace-objects","-C",repo,...args],{env,maxBuffer:64*1024*1024,stdio:["ignore","pipe","pipe"]});}
function listContent(git){return sorted(git("cat-file","--batch-all-objects","--batch-check=%(objecttype) %(objectname)").toString().split("\n").filter(l=>l.startsWith("blob ")).map(l=>l.slice(5)));}
function checkTree(git,lock){
 assert.equal(git("rev-parse",PIN+"^{tree}").toString().trim(),TREE,"wrong source version");
 const tree=new Map(git("ls-tree","-r","-z",PIN).toString().split("\0").filter(Boolean).map(l=>{const [h,p]=l.split("\t");return [p,h];}));
 for(const f of lock.files)assert.equal(tree.get(f.path),"100644 blob "+f.blob,"source lock mismatch "+f.path);
}
function cacheConfig(repo){
 realDir(repo);const g=path.join(repo,".git");realDir(g);realDir(path.join(g,"objects"));realDir(path.join(g,"objects/info"));realDir(path.join(g,"objects/pack"));realFile(path.join(g,"config"));
 assert.ok(!fs.existsSync(path.join(g,"objects/info/alternates"))&&!fs.existsSync(path.join(g,"objects/info/http-alternates")),"alternates prohibited");
 const cfg=fs.readFileSync(path.join(g,"config"),"utf8");
 // The tool creates this exact config; fetch updates only promisor and filter in this file.
 const parsed=cfg.split("\n").filter(l=>l.trim());
 assert.ok(parsed.every(l=>/^\[(?:core|remote "origin")\]$/.test(l)||/^\s+(?:repositoryformatversion = [01]|filemode = true|bare = false|logallrefupdates = true|url = https:\/\/github\.com\/libnoname\/noname\.git|fetch = \+refs\/heads\/\*:refs\/remotes\/origin\/\*|promisor = true|partialclonefilter = blob:none)$/.test(l)),"unexpected Git cache config");
}
export function verifyView(source,selected){
 const expected=new Map(selected.map(f=>[f.path,f.blob])),seen=new Set();
 function visit(dir,relative=""){
  const d=realDir(dir);assert.equal(d.mode&0o222,0,"writable view directory");
  for(const name of fs.readdirSync(dir)){
   const rel=relative?relative+"/"+name:name,p=path.join(dir,name),s=fs.lstatSync(p);
   if(s.isDirectory()){assert.ok([...expected.keys()].some(k=>k.startsWith(rel+"/")),"extra source directory");visit(p,rel);}
   else{assert.ok(expected.has(rel),"extra source view path");assert.equal(realFile(p).mode&0o222,0,"writable source file");assert.equal(gitBlob(fs.readFileSync(p)),expected.get(rel),"source blob mismatch "+rel);seen.add(rel);}
  }
 }
 visit(source);assert.deepEqual(sorted(seen),sorted(expected.keys()),"missing source path");
}
function writeView(view,selected,git){
 fs.mkdirSync(view);const dirs=new Set([view]);
 for(const f of selected){const p=path.join(view,f.path),d=path.dirname(p);fs.mkdirSync(d,{recursive:true});let dir=d;while(dir!==view){dirs.add(dir);dir=path.dirname(dir);}const bytes=git("cat-file","blob",f.blob);assert.equal(gitBlob(bytes),f.blob,"content-addressed bytes mismatch");fs.writeFileSync(p,bytes,{flag:"wx",mode:0o444});}
 for(const dir of dirs)fs.chmodSync(dir,0o555);
}
export function hydrate(cache,profiles,{verifyOnly=false,lock=fileLock}={}){
 const start=performance.now();checkLock(lock);profiles=unique(profiles);assert.ok(profiles.length&&profiles.every(p=>Object.hasOwn(lock.profiles,p)),"invalid source consumer");
 const selected=lock.files.filter(f=>f.consumers.some(c=>profiles.includes(c))),wanted=unique(selected.map(f=>f.blob)),allowed=new Set(lock.files.map(f=>f.blob));
 const seal=hash("sha256",json({commit:PIN,tree:TREE,files:selected.map(({path,blob})=>({path,blob}))})),root=path.resolve(cache),repo=path.join(root,"git"),views=path.join(root,"views"),source=path.join(views,seal),stateFile=path.join(root,"state.json"),busy=path.join(root,".busy");
 const cold=!fs.existsSync(root);
 if(cold){assert.ok(!verifyOnly,"cache missing");fs.mkdirSync(root,{recursive:false,mode:0o700});}
 realDir(root);fs.mkdirSync(busy); // fail on concurrent update; stale lock needs independent review
 try{
  let old=[],oldViews=[];
  if(cold){fs.mkdirSync(repo);fs.mkdirSync(views);const git=runner(repo);git("init","--quiet");git("remote","add","origin",UPSTREAM);git("fetch","--quiet","--depth=1","--no-tags","--filter=blob:none","origin",PIN);}
  else{
   const st=readJSON(stateFile);assert.equal(st.schema,"opensha-noname-source-cache/1");assert.equal(st.commit,PIN);assert.equal(st.tree,TREE);assert.ok(Array.isArray(st.blobs)&&st.blobs.every(b=>hex.test(b)&&allowed.has(b)),"unknown cached blob");old=st.blobs;assert.ok(Array.isArray(st.views)&&st.views.every(v=>/^[0-9a-f]{64}$/.test(v)));oldViews=st.views;realDir(views);assert.deepEqual(sorted(fs.readdirSync(views)),sorted(oldViews),"missing or extra sealed view");
  }
  cacheConfig(repo);const git=runner(repo);checkTree(git,lock);
  const before=listContent(git);assert.deepEqual(before,old,"missing or polluted cache blobs");
  for(const b of before)assert.equal(gitBlob(git("cat-file","blob",b)),b,"corrupt cached blob "+b);
  const missing=wanted.filter(b=>!before.includes(b));
  assert.ok(!verifyOnly||!missing.length,"required source blobs absent");
  if(fs.existsSync(source)){assert.equal(missing.length,0,"stale view with missing cache objects");verifyView(source,selected);}
  else assert.ok(!verifyOnly,"sealed source view missing");
  for(let i=0;i<missing.length;i+=32)git("fetch","--quiet","--no-tags","--no-filter","origin",...missing.slice(i,i+32));
  const after=listContent(git);assert.deepEqual(after,unique([...before,...missing]),"unexpected downloaded blobs");
  for(const b of missing)assert.equal(gitBlob(git("cat-file","blob",b)),b,"downloaded blob mismatch");
  if(!fs.existsSync(source)){writeView(source,selected,git);verifyView(source,selected);}
  if(cold||missing.length||!oldViews.includes(seal)){const temp=stateFile+".new";fs.writeFileSync(temp,json({schema:"opensha-noname-source-cache/1",commit:PIN,tree:TREE,blobs:after,views:unique([...oldViews,seal])}),{flag:"wx",mode:0o444});fs.renameSync(temp,stateFile);}
  return {schema:"opensha-noname-source-receipt/1",commit:PIN,tree:TREE,seal,source,repo,profiles,paths:selected.length,requiredBlobs:wanted.length,cachedBlobs:after.length,downloadedBlobs:after.filter(x=>!before.includes(x)).length,checkout:false,elapsedMs:Math.round(performance.now()-start)};
 }finally{fs.rmdirSync(busy);}
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [cache,selection="all",flag]=process.argv.slice(2);assert.ok(cache&&(!flag||flag==="--verify-only"),"usage: hydrate.mjs cache-dir [all|registry,closure,qa,ast,media] [--verify-only]");const profiles=selection==="all"?Object.keys(fileLock.profiles):selection.split(",");console.log(JSON.stringify(hydrate(cache,profiles,{verifyOnly:flag==="--verify-only"})));
}
