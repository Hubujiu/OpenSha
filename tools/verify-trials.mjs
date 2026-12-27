import {writeFileSync,appendFileSync} from "node:fs";
import {execFileSync,spawnSync} from "node:child_process";
import {resolve} from "node:path";
import assert from "node:assert/strict";
import {trialFrame} from "../engine/abilities/certify.ts";
import {playRoster} from "./strain.mjs";
import {actors} from "../standard/lab.ts";

function record(names,seed) {
  const r={steps:[]};
  playRoster(names,seed,"mixed",(g,a)=>{
    if(a)r.steps.push({actor:a.actor,stamp:a.at,moves:g.transfers,next:trialFrame(g)});
    else Object.assign(r,{initialMoves:g.transfers,initialCaps:g.scenario.seats.map(p=>p.maxHp),initial:trialFrame(g)});
  });
  return r;
}

export function verifyTrials(runner,work) {
  const path=resolve(work,"bench.trace.ndjson"),bad=resolve(work,"bench-rejected.trace.ndjson");
  writeFileSync(path,"");
  let errors=0,checkedRights=false;
  function reject(record,edit,label) {
    const fake=structuredClone(record);
    edit(fake);
    writeFileSync(bad,JSON.stringify(fake)+"\n");
    const result=spawnSync(runner,["laboratory",bad],{encoding:"utf8",windowsHide:true});
    assert.equal(result.status,1,label);
    assert.match(result.stderr,/laboratory rejected/,label);
    errors++;
  }
  const names=actors.map(p=>p.name);
  for(let offset=0;offset<names.length;offset+=4) {
    const group=names.slice(offset,offset+4);
    while(group.length<4)group.push(names[group.length-1]);
    const r=record(group,offset+578);
    appendFileSync(path,JSON.stringify(r)+"\n");
    if(offset===0) {
      reject(r,v=>v.steps[0].stamp++,"command replay");
      reject(r,v=>v.steps[0].actor=4,"unseated actor");
      reject(r,v=>v.steps[0].next.seats[0].team=8,"changed allegiance");
      reject(r,v=>v.initialCaps[0]++,"bad initial health");
      reject(r,v=>v.steps[0].next.seats[0].hp--,"unsupported wound");
      reject(r,v=>v.initialMoves.pop(),"missing opening transfer");
      reject(r,v=>v.steps.find(s=>s.moves.length).moves.pop(),"lost physical card");
      reject(r,v=>v.steps.at(-1).next.winners=[],"false winner");
      reject(r,v=>v.steps.push(v.steps.at(-1)),"postgame command");
      reject(r,v=>v.steps.pop(),"unfinished trace");
    }
    if(!checkedRights){
      const i=r.steps.findIndex((e,i)=>i<r.steps.length-1 && e.next.seats.some(t=>t.spent.length));
      if(i<0)continue;
      const j=r.steps[i].next.seats.findIndex(t=>t.spent.length);
      reject(r,v=>v.steps[i+1].next.seats[j].spent=[],"limited ability rearmed");
      reject(r,v=>v.steps[i].next.seats[j].spent.push(r.steps[i].next.seats[j].spent[0]),"double use");
      checkedRights=true;
    }
  }
  assert.ok(checkedRights,"Exercise a limited ability");
  execFileSync(runner,["laboratory",path],{stdio:"inherit",windowsHide:true});
  console.log("Lean rejected "+errors+" modified laboratory records.");
}
