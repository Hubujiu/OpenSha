// All raw frames/traces remain in ignored .nsh/verify. No private cards enter committed evidence.
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {runCohort} from "../tests/h110-cohort.ts";
import {maDai,wuYi,benxiFlag} from "../engine/abilities/h110-cohort-binding.ts";
const root=fileURLToPath(new URL("../",import.meta.url)),formal=resolve(root,"formal"),work=resolve(root,".nsh/verify");
mkdirSync(work,{recursive:true});
const lake=process.platform==="win32"?"lake.exe":"lake",runner=resolve(formal,".lake/build/bin",process.platform==="win32"?"rules.exe":"rules");
for(const proof of ["H110B.lean","H110C.lean"])execFileSync(lake,["env","lean",proof],{cwd:formal,stdio:"inherit"});
function verify(trace,name,want=0){
  const file=resolve(work,"h110-cohort-"+name+".ndjson");writeFileSync(file,JSON.stringify(trace)+"\n");
  const r=spawnSync(runner,["verify",file],{cwd:root,encoding:"utf8"});
  if(r.error)throw r.error;assert.equal(r.signal,null);
  assert.equal(r.status,want,r.stderr||r.stdout);
  console.log(name,r.stdout.trim());
}
for(const [key,seed,decline] of [[maDai,2,false],[maDai,2,true],[wuYi,0,false],[wuYi,1,false]]){
  const {summary,trace}=runCohort(key,seed,decline,true),name=key+"-"+seed+(decline?"-decline":"");
  verify(trace,name);
  if(key===wuYi){
    const index=trace.moves.findIndex((m,i)=>m.next.flags.filter(x=>x===benxiFlag).length>
      (i?trace.moves[i-1].next:trace.initial).flags.filter(x=>x===benxiFlag).length && m.next.turn===(i?trace.moves[i-1].next:trace.initial).turn);
    assert.ok(index>=0);
    const forged=structuredClone(trace);
    forged.moves[index].next.flags.push(benxiFlag);
    verify(forged,name+"-forged-count",1);
    const erased=structuredClone(trace);
    erased.moves[index].next.flags=erased.moves[index].next.flags.filter(x=>x!==benxiFlag);
    verify(erased,name+"-erased-count",1);
    if(summary.counterUses>0){
      const prior=i=>i?trace.moves[i-1].next:trace.initial;
      const counter=trace.moves.findIndex((m,i)=>m.action.kind===6 && prior(i).demand===3 && m.action.actor===prior(i).owner &&
        m.next.flags.filter(x=>x===benxiFlag).length>prior(i).flags.filter(x=>x===benxiFlag).length);
      assert.ok(counter>=0,"missing real owner counter transition");
      const noCounter=structuredClone(trace);const flags=noCounter.moves[counter].next.flags;
      flags.splice(flags.lastIndexOf(benxiFlag),1);
      verify(noCounter,name+"-erased-counter-count",1);
      const extraCounter=structuredClone(trace);extraCounter.moves[counter].next.flags.push(benxiFlag);
      verify(extraCounter,name+"-forged-counter-count",1);
    }

    const targets=structuredClone(trace),aim=targets.moves.find(m=>m.action.targets.length>1&&m.action.kind===2&&
      m.next.people[m.action.actor]?.general===wuYi);
    assert.ok(aim);aim.action.targets[1]=aim.action.targets[0];
    verify(targets,name+"-duplicate-target",1);
  }else{
    const wrong=structuredClone(trace);wrong.moves[0].action.actor=(wrong.moves[0].action.actor+1)%5;
    verify(wrong,name+"-foreign-draft",1);
  }
  console.log(JSON.stringify(summary));
}
