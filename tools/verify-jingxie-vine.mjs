import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdtempSync,rmSync,writeFileSync,readFileSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {vineReplay,mode} from "../tests/jingxie-vine.ts";
import {playVineEdge} from "./jingxie-vine-edge.mjs";
import {encode,restore} from "../engine/index.ts";
import {checkJingxie,checkVineEntry} from "../engine/abilities/jingxie-kernel.ts";
const lean=process.argv.includes("--lean"),hash=x=>createHash("sha256").update(x).digest("hex");
function verify(raw,kind){if(!lean)return null;const dir=mkdtempSync(join(tmpdir(),"opensha-vine-"));
 try{const path=join(dir,"trace.ndjson");writeFileSync(path,raw);const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",path],{encoding:"utf8"});assert.equal(r.signal,null);assert.equal(r.status,kind==="real"?0:1,kind+" "+r.stderr);return (r.stdout||r.stderr).trim();}
 finally{rmSync(dir,{recursive:true,force:true});}}
const evidence=JSON.parse(readFileSync(new URL("../docs/tasks/jingxie-vine-native-evidence.json",import.meta.url),"utf8"));
const results=[],mutants=[],started=Date.now();
function verifyMatch(strategy,e,match,trace){
 assert.equal(match.state.result,e.winner);assert.equal(trace.moves.length,e.steps);
 const save=encode(match),raw=JSON.stringify(trace)+"\n";assert.equal(encode(restore(mode,save)),save);
 assert.equal(hash(raw),e.traceSHA);assert.equal(hash(save),e.saveSHA);
 results.push({strategy,seed:e.seed,steps:e.steps,winner:e.winner,traceSHA:e.traceSHA,saveSHA:e.saveSHA,lean:verify(raw,"real")});
}
function mutate(trace,kind,f){
 const t=structuredClone(trace);f(t);const raw=JSON.stringify(t)+"\n";mutants.push({kind,sha:hash(raw),lean:verify(raw,kind)});
}
for(const e of evidence.base){
 const {match,trace,...actual}=vineReplay(e.seed);const {seed,steps,winner,traceSHA,saveSHA,...expected}=e;
 assert.deepEqual(actual,expected);verifyMatch("base",e,match,trace);
 if(e.seed!==29)continue;
 const i=trace.moves.findIndex(x=>x.next.jingxie.issued.some(y=>y.card===152));assert.ok(i>0);
 mutate(trace,"v5-loses-mode",t=>delete t.moves[i].next.jingxie.vineEnabled);
 mutate(trace,"wrong-vine-copy",t=>t.moves[i].next.jingxie.issued.find(x=>x.card===152).card=151);
 mutate(trace,"stale-vine-stamp",t=>t.moves[i].next.jingxie.issued.find(x=>x.card===152).stamp=1);
 for(const [kind,value] of [["null",null],["number",1],["string","true"]])mutate(trace,"invalid-vineEnabled-"+kind,t=>t.initial.jingxie.vineEnabled=value);
 const blocked=actual.prevented.find(x=>{
  if(x.name!=="铁索连环")return false;
  const j=trace.moves.findIndex(m=>m.next.revision===x.at+1);if(j<=0)return false;
  const p=trace.moves[j-1].next,n=trace.moves[j].next;
  return n.transfers.every(m=>m.id!==x.armor)&&(p.resolving.includes(x.card)||n.transfers.some(m=>m.id===x.card&&m.dst===2));
 });assert.ok(blocked);
 const j=trace.moves.findIndex(m=>m.next.revision===blocked.at+1);assert.ok(j>0);
 const p=trace.moves[j-1].next,n=trace.moves[j].next;
 assert.ok(checkJingxie(p,n,trace.moves[j].action));assert.ok(checkVineEntry(p,n));
 assert.ok(p.resolving.includes(blocked.card)||n.transfers.some(m=>m.id===blocked.card&&m.dst===2));
 mutate(trace,"secretly-link-unlinked-upgraded-vine",t=>{
  const next=t.moves[j].next,seat=blocked.actor;
  next.people[seat].edits.push({kind:0,value:blocked.card});next.people[seat].status.linked=true;
  assert.equal(checkVineEntry(p,next),false);assert.equal(checkJingxie(p,next,t.moves[j].action),false);
 });
}
for(const e of evidence.edge){
 const {match,trace,...actual}=playVineEdge(e.seed);assert.deepEqual(actual,e);verifyMatch("edge",e,match,trace);
 if(e.seed!==81)continue;
 const release=actual.records.find(x=>x.kind==="linked-owner-unlinks");assert.ok(release);
 const i=trace.moves.findIndex(x=>x.next.revision===release.at+1);assert.ok(i>0);
 const p=trace.moves[i-1].next,n=trace.moves[i].next,seat=release.actor,edit=n.people[seat].edits.find(x=>x.kind===0);assert.ok(edit);
 assert.ok(p.people[seat].status.linked&&!n.people[seat].status.linked);assert.ok(checkVineEntry(p,n));
 mutate(trace,"relink-after-allowed-unlink",t=>{
  const q=t.moves[i].next;q.people[seat].edits.push({...edit});q.people[seat].status.linked=true;
  assert.equal(checkVineEntry(p,q),false);assert.equal(checkJingxie(p,q,t.moves[i].action),false);
 });
}
assert.equal(results.length,5);assert.equal(mutants.length,8);
console.log(JSON.stringify({vineVerification:lean,elapsedMs:Date.now()-started,results,mutants:mutants.map(({kind,sha,lean})=>({kind,sha,lean}))},null,2));
console.log(JSON.stringify({vineVerification:lean,elapsedMs:Date.now()-started,accepted:results.map(({strategy,seed,steps,traceSHA,saveSHA})=>({strategy,seed,steps,traceSHA,saveSHA})),rejected:mutants.length,baseBlock:evidence.base.reduce((n,x)=>n+x.prevented.filter(y=>y.name==="铁索连环").length,0),edges:evidence.edge.map(({seed,w})=>({seed,w}))}));
