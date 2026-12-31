import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {runAng} from "../tests/caoang-trial.ts";
const root=fileURLToPath(new URL("../",import.meta.url)),formal=resolve(root,"formal"),work=resolve(root,".nsh/verify");
mkdirSync(work,{recursive:true});
const lake=process.platform==="win32"?"lake.exe":"lake",runner=resolve(formal,".lake/build/bin",process.platform==="win32"?"rules.exe":"rules");
execFileSync(lake,["env","lean","H23439.lean"],{cwd:formal,stdio:"inherit"});
function verify(trace,name,want=0){
  const file=resolve(work,"caoang-"+name+".ndjson");writeFileSync(file,JSON.stringify(trace)+"\n");
  const r=spawnSync(runner,["verify",file],{cwd:root,encoding:"utf8"});if(r.error)throw r.error;assert.equal(r.signal,null);assert.equal(r.status,want,r.stderr||r.stdout);console.log(name,r.stdout.trim());
}
for(const [seed,policy] of [[0,"accept"],[1,"declineEquip"],[0,"decline"]]){
  const {summary,trace,windows}=runAng(seed,policy,true),name="msgs-3439-classic-"+seed+"-"+policy;
  verify(trace,name);
  const first=windows[0];assert.ok(first);
  const foreign=structuredClone(trace);foreign.moves[first.index].action.actor=(first.actor+1)%5;verify(foreign,name+"-foreign-offer",1);
  const invalid=structuredClone(trace);invalid.moves[first.index].action.choice=1000;verify(invalid,name+"-unavailable-choice",1);
  const gift=windows.find(w=>w.title.endsWith("交牌"));
  if(gift){
    const wrong=structuredClone(trace),transfer=wrong.moves[gift.index].next.transfers.find(m=>m.id===gift.card);assert.ok(transfer);transfer.dst=(transfer.dst+4)%23;verify(wrong,name+"-wrong-gift-ledger",1);
  }
  const equip=windows.find(w=>w.title.endsWith("使用装备"));
  if(equip){const wrong=structuredClone(trace);wrong.moves[equip.index].action.actor=(equip.actor+1)%5;verify(wrong,name+"-foreign-equip",1);}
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
