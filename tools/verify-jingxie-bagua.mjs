import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {baguaReplay,mode} from "../tests/jingxie-bagua.ts";
import {encode,restore} from "../engine/index.ts";
const lean=process.argv.includes("--lean"),hash=x=>createHash("sha256").update(x).digest("hex");
function verify(raw,kind){if(!lean)return null;const dir=mkdtempSync(join(tmpdir(),"opensha-bagua-"));
 try{const path=join(dir,"trace.ndjson");writeFileSync(path,raw);const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",path],{encoding:"utf8"});assert.equal(r.signal,null);assert.equal(r.status,kind==="real"?0:1,kind+" "+r.stderr);return (r.stdout||r.stderr).trim();}
 finally{rmSync(dir,{recursive:true,force:true});}}
const results=[],mutants=[];
for(const seed of [1,11,29]){
 const {match,trace,...stats}=baguaReplay(seed);assert.ok(match.state.result&&stats.selected&&stats.upgrades&&stats.judgments.length);assert.equal(encode(restore(mode,encode(match))),encode(match));
 const raw=JSON.stringify(trace)+"\n";results.push({seed,steps:trace.moves.length,winner:match.state.result,traceSHA:hash(raw),saveSHA:hash(encode(match)),lean:verify(raw,"real"),...stats});
 if(seed===1){
  // Exact assertions formerly in the long NSH callback. Preserve the same
  // full seed, behavior, terminal result, and byte-identical cold restore.
  assert.ok(stats.stale>0);
  assert.ok(stats.judgments.some(j=>j.suit==="♣"&&j.success&&j.next==="play"&&j.armor===149));
  assert.ok(stats.judgments.some(j=>j.suit==="♠"&&!j.success&&j.next==="evade"));
  assert.ok(stats.judgments.some(j=>j.suit==="♦"&&j.success));
  assert.equal(trace.moves.length,103);
  assert.equal(match.state.result,"反贼");
  assert.equal(hash(raw),"95926840181f2d752d5029296531557b2f6d72df824db2e6e8d003899e03f423");
  assert.equal(hash(encode(match)),"0fa0c0779a259e478d31b754f72a3c0cee5b75ce3cc08a99d8de318b97afc2f2");
  const i=trace.moves.findIndex(x=>x.next.jingxie.issued.some(e=>e.card===149));assert.ok(i>0);
  const change=(kind,f)=>{const t=structuredClone(trace);f(t);const raw=JSON.stringify(t)+"\n";mutants.push({kind,sha:hash(raw),lean:verify(raw,kind)});};
  change("v3-loses-mode",t=>delete t.moves[i].next.jingxie.baguaEnabled);
  change("wrong-bagua-copy",t=>t.moves[i].next.jingxie.issued.find(e=>e.card===149).card=148);
  change("stale-bagua-stamp",t=>t.moves[i].next.jingxie.issued.find(e=>e.card===149).stamp=1);
  change("decline-with-bagua",t=>t.moves[i].action.choice=t.moves[i-1].next.jingxie.offer.length);
  for(const field of ["shieldEnabled","baguaEnabled"])for(const [kind,value] of [["null",null],["number",1],["string","true"]])change(`invalid-${field}-${kind}`,t=>t.initial.jingxie[field]=value);
 }
}
const j=results.flatMap(x=>x.judgments);assert.ok(j.some(x=>x.suit==="♣"&&x.success)&&j.some(x=>x.suit==="♠"&&!x.success)&&j.some(x=>x.armor===148)&&j.some(x=>x.armor===149)&&j.some(x=>x.actor!==x.issuer));
console.log(JSON.stringify({scope:"actual separate v3 Bagua trial; no default hero selection; formal judgment outcome proof remains separate",formal:lean,results,mutants},null,2));
