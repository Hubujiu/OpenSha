// All raw frames/traces remain in ignored .nsh/verify. No private cards enter committed evidence.
import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {runCohort} from "../tests/h110-cohort.ts";
import {maDai,wuYi,benxiFlag} from "../engine/abilities/h110-cohort-binding.ts";
import {newMatch,submit,chooseBotAction,perspective,encode,restore} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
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
  if(key===maDai){
    const index=trace.moves.findIndex((m,i)=>i&&trace.moves[i-1].next.pilot.interruptions?.some(r=>r.route==="replace"));
    assert.ok(index>0);
    const replacement=structuredClone(trace);
    assert.equal(replacement.moves[index-1].next.count,2);
    assert.equal(replacement.moves[index].action.choice,Number(decline));
    replacement.moves[index].action.choice=Number(!decline);
    verify(replacement,name+"-replacement-offset",1);
  }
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

// Product-selected Wu Yi with the ordinary bot policy reaches a real
// judgment counterspell that resolves directly into the play phase.
// The original phase reset erased this legitimate whole-turn use count.
{
  const mode=pilotIdentity(5,wuYi);
  let match=newMatch(mode,1),boundary=-1;
  const trace={initial:project(match.state),moves:[]};
  while(match.state.prompt && match.moves.length<2500){
    const view=perspective(match.state,match.state.prompt.actor),before=project(match.state);
    let action=chooseBotAction(view);
    if(match.state.draft && view.viewer===0){
      const index=view.candidates.findIndex(h=>h.versionKey===wuYi);
      assert.ok(index>=0);action=view.actions[index];
    }
    match=submit(match,action);
    const next=project(match.state),cmd=command(action);
    trace.moves.push({action:cmd,next});
    if(before.phase===1 && next.phase===3 && before.turn===next.turn &&
      before.demand===3 && cmd.kind===6 && cmd.actor===before.owner){
      boundary=trace.moves.length-1;
      assert.equal(next.flags.filter(f=>f===benxiFlag).length,
        before.flags.filter(f=>f===benxiFlag).length+1);
      const erased=structuredClone(next);
      erased.flags=erased.flags.filter(f=>f!==benxiFlag);
      assert.throws(()=>certify(before,erased,cmd));
    }
  }
  assert.notEqual(match.state.result,null);
  assert.ok(boundary>=0,"missing judgment-to-play counterspell");
  assert.equal(encode(restore(mode,encode(match))),encode(match));
  verify(trace,"product-wuyi-ordinary-seed1");
  const erased=structuredClone(trace);
  erased.moves[boundary].next.flags=erased.moves[boundary].next.flags.filter(f=>f!==benxiFlag);
  verify(erased,"product-wuyi-erased-judgment-counter",1);
  console.log(JSON.stringify({key:wuYi,policy:"ordinary-product",seed:1,moves:trace.moves.length,boundary}));
}
