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
// Individually observed real seeds (bounded Node probes 52141981054,
// 52142510016, 52143058700). No state fabrication or seed searching in proof.
const expected=[
  {
    "seed": 68,
    "steps": 179,
    "winner": "反贼",
    "traceSHA": "0cd093d614613500143bda997e0232d940883bee3bc8a56128b495c83588c3c0",
    "saveSHA": "4e4cda0edcc2ec7e927f4abf6a917dc5da03217aad51377699b3a689af3d3ded",
    "loss": {
      "at": 39,
      "actor": 3,
      "issuer": 3,
      "healed": 0,
      "drawn": 2,
      "wounded": false,
      "before": {
        "hp": 3,
        "cap": 3,
        "life": 0,
        "phase": 3,
        "prompt": 2,
        "seat": 4,
        "owner": 4,
        "armor": true,
        "result": 0
      },
      "after": {
        "hp": 3,
        "cap": 3,
        "life": 0,
        "phase": 3,
        "prompt": 3,
        "result": 0,
        "armor": false,
        "changes": [],
        "deaths": [],
        "departures": [
          {
            "id": 153,
            "src": 16,
            "dst": 1,
            "bottom": false
          }
        ],
        "drawReceiptCount": 2
      },
      "command": {
        "kind": 0,
        "choice": 1,
        "actor": 4
      }
    }
  },
  {
    "seed": 156,
    "steps": 101,
    "winner": "反贼",
    "traceSHA": "8121cf77badb309c24963e199267f6d7fb60d5240194f5ae91b235434384fa48",
    "saveSHA": "dc739e4babc96d7c6cbbf6ab99103ffa3fac4e965b8a0d586022bc18317e5bb4",
    "loss": {
      "at": 67,
      "actor": 2,
      "issuer": 2,
      "healed": 0,
      "drawn": 0,
      "wounded": true,
      "before": {
        "hp": 1,
        "cap": 3,
        "life": 0,
        "phase": 3,
        "prompt": 3,
        "seat": 1,
        "owner": 1,
        "armor": true,
        "result": 0
      },
      "after": {
        "hp": 0,
        "cap": 3,
        "life": 2,
        "phase": 3,
        "prompt": 3,
        "result": 0,
        "armor": false,
        "changes": [
          {
            "kind": 0,
            "amount": 1
          },
          {
            "kind": 4,
            "amount": 0
          }
        ],
        "deaths": [
          {
            "victim": 2,
            "credit": 1,
            "start": 1,
            "stop": 4
          }
        ],
        "departures": [
          {
            "id": 153,
            "src": 12,
            "dst": 1,
            "bottom": false
          }
        ],
        "drawReceiptCount": 0
      },
      "command": {
        "kind": 2,
        "choice": 0,
        "actor": 1
      }
    }
  },
  {
    "seed": 668,
    "steps": 105,
    "winner": "主忠",
    "traceSHA": "b287ad5da793181cb38d2ea582262a2fbfacffbbb7e299359d02b65ff5e4b4a1",
    "saveSHA": "91f9405fb526be43c8b43fed7e77b251aa1ccc3ca99ad7440033c44f871e4f3d",
    "loss": {
      "at": 64,
      "actor": 1,
      "issuer": 1,
      "healed": 0,
      "drawn": 0,
      "wounded": true,
      "before": {
        "hp": 1,
        "cap": 3,
        "life": 0,
        "phase": 3,
        "prompt": 3,
        "seat": 0,
        "owner": 0,
        "armor": true,
        "result": 0
      },
      "after": {
        "hp": 0,
        "cap": 3,
        "life": 2,
        "phase": 3,
        "prompt": 3,
        "result": 0,
        "armor": false,
        "changes": [
          {
            "kind": 0,
            "amount": 1
          },
          {
            "kind": 4,
            "amount": 0
          }
        ],
        "deaths": [
          {
            "victim": 1,
            "credit": 0,
            "start": 1,
            "stop": 4
          }
        ],
        "departures": [
          {
            "id": 153,
            "src": 8,
            "dst": 1,
            "bottom": false
          }
        ],
        "drawReceiptCount": 0
      },
      "command": {
        "kind": 2,
        "choice": 0,
        "actor": 0
      }
    }
  },
  {
    "seed": 687,
    "steps": 149,
    "winner": "反贼",
    "traceSHA": "0ef77f075168d68fa7996013a840782e38c8abab3b54a1877fad47eb5babaa0b",
    "saveSHA": "05802a391bfbf8f1b45a2f235ba7f3eaa62efce418c1cb2a05171855e5504f91",
    "loss": {
      "at": 32,
      "actor": 3,
      "issuer": 3,
      "healed": 1,
      "drawn": 2,
      "wounded": true,
      "before": {
        "hp": 2,
        "cap": 3,
        "life": 0,
        "phase": 3,
        "prompt": 2,
        "seat": 4,
        "owner": 4,
        "armor": true,
        "result": 0
      },
      "after": {
        "hp": 3,
        "cap": 3,
        "life": 0,
        "phase": 3,
        "prompt": 3,
        "result": 0,
        "armor": false,
        "changes": [
          {
            "kind": 2,
            "amount": 1
          }
        ],
        "deaths": [],
        "departures": [
          {
            "id": 153,
            "src": 16,
            "dst": 1,
            "bottom": false
          }
        ],
        "drawReceiptCount": 2
      },
      "command": {
        "kind": 0,
        "choice": 1,
        "actor": 4
      }
    }
  }
];
const results=[],mutants=[],started=Date.now();
for(const e of expected){
 const seed=e.seed,start=Date.now(),{match,trace,...stats}=lionReplay(seed);
 assert.equal(match.state.result,e.winner);assert.equal(trace.moves.length,e.steps);
 assert.ok(stats.selected);assert.equal(stats.upgrades,1);assert.equal(stats.stale,1);assert.equal(stats.restores,1);assert.equal(stats.transfer,2);
 const save=encode(match),raw=JSON.stringify(trace)+"\n";assert.equal(encode(restore(mode,save)),save);
 assert.equal(hash(raw),e.traceSHA);assert.equal(hash(save),e.saveSHA);
 const {before,after,command,...loss}=e.loss;assert.deepEqual(stats.losses,[loss]);
 // Bind the actual physical departure and vital/transfer receipts, not just
 // a convenient draw event. Dead cleanup cannot draw or resurrect a victim.
 const i=trace.moves.findIndex(x=>x.next.revision===loss.at+1);assert.ok(i>0);
 const p=trace.moves[i-1].next,n=trace.moves[i].next,action=trace.moves[i].action,seat=loss.actor,q=p.people[seat],t=n.people[seat];
 assert.deepEqual({hp:q.hp,cap:q.cap,life:q.life,phase:p.phase,prompt:p.prompt,seat:p.actor,owner:p.owner,armor:q.equipment.includes(153),result:p.result},before);
 assert.deepEqual({hp:t.hp,cap:t.cap,life:t.life,phase:n.phase,prompt:n.prompt,result:n.result,armor:t.equipment.includes(153),changes:t.changes,deaths:n.deaths,departures:n.transfers.filter(x=>x.id===153&&x.src===4+4*seat),drawReceiptCount:n.transfers.filter(x=>x.dst===3+4*seat&&x.src===0).length},after);
 assert.deepEqual({kind:action.kind,choice:action.choice,actor:action.actor},command);
 assert.ok(p.jingxie.issued.some(x=>x.card===153&&x.issuer===loss.issuer));
 results.push({seed,steps:e.steps,winner:e.winner,traceSHA:e.traceSHA,saveSHA:e.saveSHA,lean:verify(raw,"real"),elapsedMs:Date.now()-start,...stats,departure:{before,after,command}});
 if(seed!==68)continue;
 const issued=trace.moves.findIndex(x=>x.next.jingxie.issued.some(e=>e.card===153));assert.ok(issued>0);
 const change=(kind,f)=>{const t=structuredClone(trace);f(t);const raw=JSON.stringify(t)+"\n";mutants.push({kind,sha:hash(raw),lean:verify(raw,kind)});};
 change("v4-loses-mode",t=>delete t.moves[issued].next.jingxie.lionEnabled);
 change("wrong-lion-copy",t=>t.moves[issued].next.jingxie.issued.find(e=>e.card===153).card=152);
 change("stale-lion-stamp",t=>t.moves[issued].next.jingxie.issued.find(e=>e.card===153).stamp=1);
 for(const [kind,value] of [["null",null],["number",1],["string","true"]])change("invalid-lionEnabled-"+kind,t=>t.initial.jingxie.lionEnabled=value);
}
assert.equal(results.length,4);assert.equal(mutants.length,6);
console.log(JSON.stringify({scope:"explicit v4 Lion trial, physical loss effects; never default enabled",formal:lean,results,mutants},null,2));
console.log(JSON.stringify({lionVerification:lean,elapsedMs:Date.now()-started,accepted:results.map(({seed,steps,traceSHA,saveSHA,losses,restores,stale,transfer})=>({seed,steps,traceSHA,saveSHA,losses,restores,stale,transfer})),rejected:mutants.length}));
