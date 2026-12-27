import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdtempSync,rmSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {crossbowReplay,mode} from "../tests/jingxie-crossbow.ts";
import {encode,restore} from "../engine/index.ts";
const lean=process.argv.includes("--lean");const hash=x=>createHash("sha256").update(x).digest("hex");
function verify(raw,kind){if(!lean)return null;const dir=mkdtempSync(join(tmpdir(),"opensha-jingxie-"));
 try{const path=join(dir,"trace.ndjson");writeFileSync(path,raw);
 const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",path],{encoding:"utf8"});assert.equal(r.signal,null);assert.equal(r.status,kind==="real"?0:1,kind+" "+r.stderr);return (r.stdout||r.stderr).trim();}
 finally{rmSync(dir,{recursive:true,force:true});}}
const results=[],negatives=[];
for(const decline of [false,true]){
 const {match,trace,...stats}=crossbowReplay(0,decline,1400,true);assert.ok(match.state.result&&stats.selected&&stats.upgrades&&stats.far&&stats.damage&&stats.responses&&stats.other&&stats.repeat&&stats.transfer&&stats.rangeRejected===1);
 if(decline)assert.equal(stats.declines,1);else assert.equal(stats.declines,0);
 const raw=JSON.stringify(trace)+"\n";assert.equal(encode(restore(mode,encode(match))),encode(match));
 results.push({seed:0,decline,steps:trace.moves.length,winner:match.state.result,traceSHA:hash(raw),saveSHA:hash(encode(match)),lean:verify(raw,"real"),...stats});
 if(!decline){const i=trace.moves.findIndex(x=>x.next.jingxie.issued.length>0);const j=trace.moves.findIndex((x,k)=>k>i&&x.next.transfers.some(m=>m.id===trace.moves[i].next.jingxie.issued[0].card));assert.ok(i>0&&j>i);
 const mutate=(kind,f)=>{const t=structuredClone(trace);f(t);const raw=JSON.stringify(t)+"\n";negatives.push({kind,sha:hash(raw),lean:verify(raw,kind)});};
 mutate("wrong-copy",t=>t.moves[i].next.jingxie.issued[0].card=135);
 mutate("wrong-issuer",t=>t.moves[i].next.jingxie.issued[0].issuer=0);
 mutate("stale-stamp",t=>t.moves[i].next.jingxie.issued[0].stamp=1);
 mutate("forged-offer",t=>t.moves[i-1].next.jingxie.offer=[135]);
 mutate("transfer-loses-overlay",t=>t.moves[j].next.jingxie.issued=[]);
 mutate("decline-with-issue",t=>t.moves[i].action.choice=t.moves[i-1].next.jingxie.offer.length);
 }}
console.log(JSON.stringify({scope:"actual identity partial crossbow trial; other four upgrades not enabled",formal:lean,results,negatives},null,2));
