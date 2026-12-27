import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {newMatch,submit,restore,encode,checkState} from "../engine/index.ts";
import {project,command} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {haoHero,haoDelta} from "../engine/abilities/h4b-hao-binding.ts";
import {haoHighDecision,haoDecision} from "../tests/h4b-hao-policy.ts";
const mode=pilotIdentity(5,haoHero.versionKey),dir=".nsh/verify/hao";
mkdirSync(dir,{recursive:true});
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
for(let seed=0;seed<70;seed++){
 let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]},hit=[];
 while(m.state.prompt&&trace.moves.length<2000){
   const g=m.state,before=project(g),a=hit.length?haoDecision(g,"zero"):haoHighDecision(g);
   m=submit(m,a);checkState(m.state);const after=project(m.state);
   trace.moves.push({action:command(a),next:after});
   for(const r of after.pilot.haoReceipts){
    if(r.expired)continue;
    const h=after.people.findIndex(p=>p.general===haoHero.versionKey),zone=i=>3+4*i;
    const n=i=>before.people[i].hand.length+after.transfers.slice(0,r.start).reduce((v,x)=>v+Number(x.dst===zone(i))-Number(x.src===zone(i)),0);
    const owner=n(h),target=n(r.target),old=Math.min(5,owner)-target;
    if(owner>5&&target>5&&old!==r.delta){
      assert.equal(r.delta,haoDelta(owner,target));hit.push({owner,target,delta:r.delta,old,revision:g.revision,closing:r.closing});
    }
   }
 }
 if(hit.length&&m.state.result){
   const saved=restore(mode,encode(m));assert.deepEqual(saved.state,m.state);assert.equal(encode(saved),encode(m));
   const path=dir+"/high.ndjson",data=JSON.stringify(trace)+"\n";writeFileSync(path,data);
   const r=spawnSync(runner,["verify",path],{encoding:"utf8"});assert.equal(r.status,0,r.stderr);
   const evidence={seed,steps:trace.moves.length,result:m.state.result,hit,traceSHA:createHash("sha256").update(data).digest("hex"),saveSHA:createHash("sha256").update(encode(m)).digest("hex")};
   console.log(r.stdout.trim(),JSON.stringify(evidence));writeFileSync(dir+"/high.json",JSON.stringify(evidence,null,2)+"\n");process.exit(0);
 }
 if(seed%10===0)console.log("searched",seed+1,"last",trace.moves.length,"hit",hit.length);
}
throw Error("No complete high-hand differential match in 70 seeds");
