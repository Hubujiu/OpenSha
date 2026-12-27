import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {lionReplay,mode} from "../tests/jingxie-lion.ts";
import {encode,restore} from "../engine/index.ts";
const lean=process.argv.includes("--lean"),hash=x=>createHash("sha256").update(x).digest("hex");
function verify(raw,kind){if(!lean)return null;const dir=mkdtempSync(join(tmpdir(),"opensha-lion-"));
 try{const path=join(dir,"trace.ndjson");writeFileSync(path,raw);const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",path],{encoding:"utf8"});assert.equal(r.signal,null);assert.equal(r.status,kind==="real"?0:1,kind+" "+r.stderr);return (r.stdout||r.stderr).trim();}
 finally{rmSync(dir,{recursive:true,force:true});}}
const tested=[],results=[],mutants=[];
for(let seed=1;seed<=24;seed++){
 const start=Date.now(),{match,trace,...stats}=lionReplay(seed);
 tested.push({seed,steps:trace.moves.length,elapsedMs:Date.now()-start,selected:stats.selected,upgrades:stats.upgrades,losses:stats.losses.length});
 if(!match.state.result||!stats.selected||!stats.upgrades||!stats.losses.some(x=>x.drawn>=2))continue;
 assert.equal(encode(restore(mode,encode(match))),encode(match));
 const raw=JSON.stringify(trace)+"\n";results.push({seed,steps:trace.moves.length,traceSHA:hash(raw),saveSHA:hash(encode(match)),lean:verify(raw,"real"),...stats});
 const i=trace.moves.findIndex(x=>x.next.jingxie.issued.some(e=>e.card===153));assert.ok(i>0);
 const change=(kind,f)=>{const t=structuredClone(trace);f(t);const raw=JSON.stringify(t)+"\n";mutants.push({kind,sha:hash(raw),lean:verify(raw,kind)});};
 change("v4-loses-mode",t=>delete t.moves[i].next.jingxie.lionEnabled);
 change("wrong-lion-copy",t=>t.moves[i].next.jingxie.issued.find(e=>e.card===153).card=152);
 change("stale-lion-stamp",t=>t.moves[i].next.jingxie.issued.find(e=>e.card===153).stamp=1);
 for(const [kind,value] of [["null",null],["number",1],["string","true"]])change("invalid-lionEnabled-"+kind,t=>t.initial.jingxie.lionEnabled=value);
 break;
}
console.log(JSON.stringify({scope:"explicit v4 Lion trial, physical loss effects; never default enabled",formal:lean,tested,results,mutants},null,2));
assert.ok(results.length,"No qualifying complete actual Lion upgrade and two-card loss receipt within bounded seed set");

console.log(JSON.stringify({lionVerification:lean,attempts:tested.length,elapsedMs:tested.reduce((n,t)=>n+t.elapsedMs,0),accepted:results.map(({seed,steps,traceSHA,saveSHA,losses,restores,stale,transfer})=>({seed,steps,traceSHA,saveSHA,losses,restores,stale,transfer})),rejected:mutants.length}));
