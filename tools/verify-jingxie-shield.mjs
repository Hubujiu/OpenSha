import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {shieldReplay,mode} from "../tests/jingxie-shield.ts";
import {encode,restore} from "../engine/index.ts";
const lean=process.argv.includes("--lean"),hash=x=>createHash("sha256").update(x).digest("hex");
function verify(raw,kind){if(!lean)return null;const dir=mkdtempSync(join(tmpdir(),"opensha-shield-"));
 try{const path=join(dir,"trace.ndjson");writeFileSync(path,raw);const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",path],{encoding:"utf8"});assert.equal(r.signal,null);assert.equal(r.status,kind==="real"?0:1,kind+" "+r.stderr);return (r.stdout||r.stderr).trim();}
 finally{rmSync(dir,{recursive:true,force:true});}}
const results=[],mutants=[];
for(const seed of [17,28,44]){
 const {match,trace,...stats}=shieldReplay(seed);assert.ok(match.state.result&&stats.selected&&stats.upgrades&&stats.attacks.length);assert.equal(encode(restore(mode,encode(match))),encode(match));
 const raw=JSON.stringify(trace)+"\n";results.push({seed,steps:trace.moves.length,winner:match.state.result,traceSHA:hash(raw),saveSHA:hash(encode(match)),lean:verify(raw,"real"),...stats});
 if(seed===28){const i=trace.moves.findIndex(x=>x.next.jingxie.issued.some(e=>e.card===150));assert.ok(i>0);
  const change=(kind,f)=>{const t=structuredClone(trace);f(t);const raw=JSON.stringify(t)+"\n";mutants.push({kind,sha:hash(raw),lean:verify(raw,kind)});};
  change("v2-loses-mode",t=>delete t.moves[i].next.jingxie.shieldEnabled);
  change("wrong-armor-id",t=>t.moves[i].next.jingxie.issued.find(e=>e.card===150).card=148);
  change("stale-shield-stamp",t=>t.moves[i].next.jingxie.issued.find(e=>e.card===150).stamp=1);
  change("decline-with-shield",t=>t.moves[i].action.choice=t.moves[i-1].next.jingxie.offer.length);
 }
}
const a=results.flatMap(x=>x.attacks);assert.ok(a.some(x=>x.suit==="♥"&&x.immune&&!x.damage)&&a.some(x=>x.suit==="♦"&&!x.immune&&x.damage)&&a.some(x=>x.bypass&&x.suit==="♥"&&!x.immune&&x.damage)&&a.some(x=>x.target!==x.issuer&&x.immune));
console.log(JSON.stringify({scope:"actual separate v2 shield trial, no default hero registration; formal armor result proof remains separate",formal:lean,results,mutants},null,2));
