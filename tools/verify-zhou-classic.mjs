import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {runZhou} from "../tests/zhou-classic-trial.ts";
const root=fileURLToPath(new URL("../",import.meta.url)),formal=resolve(root,"formal"),work=resolve(root,".nsh/verify");
mkdirSync(work,{recursive:true});
const lake=process.platform==="win32"?"lake.exe":"lake",runner=resolve(formal,".lake/build/bin",process.platform==="win32"?"rules.exe":"rules");
execFileSync(lake,["env","lean","ZhouClassic.lean"],{cwd:formal,stdio:"inherit"});
function verify(trace,name,want=0){const file=resolve(work,"zhou-classic-"+name+".ndjson");writeFileSync(file,JSON.stringify(trace)+"\n");const r=spawnSync(runner,["verify",file],{cwd:root,encoding:"utf8"});if(r.error)throw r.error;assert.equal(r.signal,null);assert.equal(r.status,want,r.stderr||r.stdout);console.log(name,r.stdout.trim());}
for(const policy of ["gift","self","decline","declineFollow"]){
  const {summary,trace,windows}=runZhou(0,policy,true),name="msgs-2938-classic-0-"+policy;
  verify(trace,name);const first=windows[0];assert.ok(first);
  const converted=structuredClone(trace),reply=converted.moves[first.index-1];
  assert.equal(reply.next.pilot.transfer.stage,"reply");
  assert.equal(reply.action.name,"");
  assert.equal(reply.next.pilot.transfer.claim,undefined);
  reply.next.pilot.transfer.claim="闪";
  verify(converted,name+"-unpaid-conversion",1);
  const wrong=structuredClone(trace);wrong.moves[first.index].action.actor=(first.actor+1)%5;verify(wrong,name+"-foreign-receipt",1);
  const invalid=structuredClone(trace);invalid.moves[first.index].action.choice=1000;verify(invalid,name+"-unavailable-choice",1);
  const give=windows.find(w=>w.title.endsWith("交闪")&&w.target!==undefined);if(give){
    const forged=structuredClone(trace),move=forged.moves[give.index].next.transfers.find(m=>m.id===give.dodge&&m.src===2);assert.ok(move);move.dst=(move.dst+4)%23;verify(forged,name+"-wrong-dodge-ledger",1);
  }
  const follow=windows.find(w=>w.title.endsWith("追杀")&&w.card!==undefined);if(follow){
    const forbidden=structuredClone(trace);forbidden.moves[follow.index].next.modes=forbidden.moves[follow.index].next.modes.filter(m=>m!==3);verify(forbidden,name+"-missing-forced-debit",1);
    const unpaid=structuredClone(trace),move=unpaid.moves[follow.index].next.transfers.find(m=>m.id===follow.card&&m.dst===2);assert.ok(move);move.src=0;verify(unpaid,name+"-unpaid-followup",1);
  }
  const seen=new Set();
  for(const {index} of windows){
    const frame=trace.moves[index-1].next,stage=frame.pilot.transfer?.stage;
    assert.ok(stage);
    if(frame.count<2||seen.has(stage))continue;
    seen.add(stage);
    const bad=structuredClone(trace),cmd=bad.moves[index].action;
    cmd.choice=(cmd.choice+1)%frame.count;
    assert.notEqual(cmd.choice,trace.moves[index].action.choice);
    verify(bad,name+"-swapped-"+stage,1);
  }
  assert.ok(seen.size);
  console.log(JSON.stringify(summary));
}
