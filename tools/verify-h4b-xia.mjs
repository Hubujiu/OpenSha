import {checkPhaseChoices} from "./choice-controls.mjs";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
import {newMatch,submit,restore,encode,trySubmit,checkState,perspective} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {xiaHero,shensu,zhengzi,xiaOptions,xiaOverlap,xiaSkip,xiaFaces} from "../tests/h4b-xia-data.ts";
import {xiaDecision} from "../tests/h4b-xia-policy.ts";
import {publicVoiceEvents,heroVoiceQueue} from "../ui/hero-voice.ts";
import {distance,attackRange} from "../engine/rules.ts";
const dir=".nsh/verify/xia";mkdirSync(dir,{recursive:true});
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
const mode=pilotIdentity(5,xiaHero.versionKey),stats=[],runs=[];
const sha=s=>createHash("sha256").update(s).digest("hex");
for(const [mask,recovery] of [[7,true],[5,false],[1,true],[0,false]]){
 let found=false;
 for(let seed=0;seed<50&&!found;seed++){
  let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]},
      score={offers:0,plans:0,shensu:0,flips:0,slashed:0,unanswerable:0,normal:0,far:0,recOffers:0,recovered:0,recDeclined:0,restores:0,skipped:0,faces:[],masks:[],damage:0};
  while(m.state.prompt&&trace.moves.length<3000){
   const g=m.state,q=g.prompt,a=xiaDecision(g,mask,recovery),before=project(g),h=g.players.findIndex(p=>p.general?.versionKey===xiaHero.versionKey);
   const isPlan=before.pilot.tag==="phasePlan",isSlash=before.pilot.tag==="phaseAttack",isRecover=before.pilot.tag==="phaseSettle";
   if(isPlan||isSlash||isRecover){
     assert.deepEqual(restore(mode,encode(m)).state,g);assert.equal(perspective(g,(q.actor+1)%5).actions.length,0);score.restores++;
   }
   const selected=isPlan?(before.pilot.phaseAccount.menu[a.index]??0):0;
   if(isPlan){score.offers++;if(selected){score.plans++;score.masks.push(selected);}}
   if(isSlash){
     const v=before.pilot.phaseAccount.menu[a.index],target=Math.floor(v/3),face=v%3,option=xiaOptions(before.pilot.phaseAccount.mask)[before.pilot.phaseAccount.cursor];
     assert.notEqual(target,before.pilot.phaseAccount.prior);score.slashed++;score.faces.push(xiaFaces[face]);
     if(option===1)score.normal++;else score.unanswerable++;
     if(distance(g,h,target)>attackRange(g,g.players[h]))score.far++;
   }
   if(isRecover){score.recOffers++;assert.ok(before.pilot.phaseAccount.harm>=g.players[h].hp);if(a.index===0)score.recovered++;else score.recDeclined++;}
   m=submit(m,a);checkState(m.state);const after=project(m.state);trace.moves.push({action:command(a),next:after});
   if(isPlan||isSlash||isRecover){
     assert.equal(trySubmit(m,a).accepted,false);assert.deepEqual(restore(mode,encode(m)).state,m.state);score.restores++;
   }
   if(selected){
     assert.ok(xiaSkip(selected).every(i=>after.pilot.phaseAccount.skipped.includes(i)));
     const edits=after.people[h].edits.filter(e=>e.kind===5);
     assert.equal(edits.length,Number(xiaOverlap(selected)));score.flips+=edits.length;
   }
   if(isSlash){
     assert.ok(after.modes.includes(3));
     if(g.turn.number===m.state.turn.number)assert.equal(after.usage.attacks,before.usage.attacks);
     const target=Math.floor(before.pilot.phaseAccount.menu[a.index]/3);
     const option=xiaOptions(before.pilot.phaseAccount.mask)[before.pilot.phaseAccount.cursor];
     if(option!==1)assert.ok(!(after.prompt===5&&after.demand===1&&after.actor===target));
   }
   if(isRecover&&a.index===0){
     assert.equal(after.people[h].edits.filter(e=>e.kind===6).length,1);
     assert.equal(after.people[h].status.faceDown,false);assert.equal(after.people[h].status.linked,false);
   }
   const events=m.state.events.filter(e=>e.seq>g.sequence);
   const hurt=events.filter(e=>e.type==="damage");
   if(h>=0)assert.deepEqual(after.pilot.phaseAccount.hits.map(r=>({source:r.source,target:r.target,amount:r.amount,turn:r.turn})),
    hurt.map(e=>({source:e.source,target:e.actor,amount:e.amount,turn:e.turn})));
   score.damage+=hurt.filter(e=>e.source===h).reduce((n,e)=>n+e.amount,0);
   score.skipped+=events.filter(e=>e.type==="skip"&&e.actor===h).length;
   const voice=events.filter(e=>e.type==="skill"&&e.origin?.versionKey===xiaHero.versionKey);
   assert.equal(voice.filter(e=>e.origin.skillId===shensu.id).length,Number(!!selected)+Number(isSlash));
   assert.equal(voice.filter(e=>e.origin.skillId===zhengzi.id).length,Number(isRecover&&a.index===0));
   score.shensu+=voice.filter(e=>e.origin.skillId===shensu.id).length;
   const queue=heroVoiceQueue([]);queue.reset("xia",g.sequence);queue.observe(publicVoiceEvents("xia",events));assert.equal(queue.take(),undefined);
  }
  const ok=m.state.result&&score.offers&&(mask===0?!score.plans&&!score.shensu:score.masks.includes(mask)&&score.far&&score.skipped&&
    (mask===7?score.flips&&score.recovered:mask===5?score.recDeclined:score.normal));
  if(!ok)continue;
  found=true;assert.equal(encode(restore(mode,encode(m))),encode(m));
  const path=dir+"/"+mask+".ndjson",data=JSON.stringify(trace)+"\n";writeFileSync(path,data);
  const r=spawnSync(runner,["verify",path],{encoding:"utf8"});assert.equal(r.status,0,r.stderr);
  const result={mask,recovery,seed,steps:trace.moves.length,result:m.state.result,...score,traceSHA:sha(data),saveSHA:sha(encode(m))};
  console.log(r.stdout.trim(),JSON.stringify(result));stats.push(result);runs.push(trace);
 }
 assert.ok(found,"missing terminal mask "+mask);
}
assert.deepEqual(checkPhaseChoices(runs,dir,["phasePlan","phaseAttack","phaseSettle"]),
  {windows:{phasePlan:29,phaseAttack:24,phaseSettle:4},count:375});
const t0=runs[0],attack=t0.moves.findIndex(m=>m.next.pilot.phaseAccount?.note?.stage==="attack"),flip=t0.moves.findIndex(m=>m.next.people.some(p=>p.edits.some(e=>e.kind===5))),
  hurt=t0.moves.findIndex(m=>m.next.pilot.phaseAccount?.hits.length),slash=t0.moves.findIndex(m=>m.next.pilot.tag==="phaseAttack"),
  recover=t0.moves.findIndex(m=>m.next.people.some(p=>p.edits.some(e=>e.kind===6)));
for(const [name,i,mutate] of [
 ["forged-face",attack,m=>m.next.pilot.phaseAccount.note.face="闪"],
 ["forged-response",attack,m=>m.next.pilot.phaseAccount.note.blocked=!m.next.pilot.phaseAccount.note.blocked],
 ["forged-target",attack,m=>m.next.pilot.phaseAccount.note.target=m.next.owner],
 ["wrong-branch",attack,m=>m.next.pilot.phaseAccount.note.branch="base"],
 ["foreign-program",slash,m=>m.next.pilot.phaseAccount.program++],
 ["additional-skip",flip,m=>m.next.pilot.phaseAccount.skipped.push(5)],
 ["lost-phase",flip,m=>m.next.pilot.phaseAccount.skipped.pop()],
 ["missing-receipt",recover,m=>m.next.pilot.phaseAccount.note=null],
 ["missing-flip",flip,m=>{const p=m.next.people.find(p=>p.edits.some(e=>e.kind===5));p.edits=p.edits.filter(e=>e.kind!==5);p.status.faceDown=!p.status.faceDown}],
 ["forged-ren-status-code",flip,m=>{const p=m.next.people.find(p=>p.edits.some(e=>e.kind===5));p.edits.find(e=>e.kind===5).kind=4}],
 ["wrong-slash-target",slash,m=>m.next.pilot.phaseAccount.menu[0]=3*m.next.owner],
 ["forged-damage",hurt,m=>m.next.pilot.phaseAccount.hits[0].amount++],
 ["missing-restore",recover,m=>{const p=m.next.people.find(p=>p.edits.some(e=>e.kind===6));p.edits=p.edits.filter(e=>e.kind!==6)}],
]){
 assert.ok(i>=0);const t=structuredClone(t0);mutate(t.moves[i]);
 const prev=i===0?t.initial:t.moves[i-1].next;assert.throws(()=>certify(prev,t.moves[i].next,t.moves[i].action));
 const path=dir+"/"+name+".ndjson";writeFileSync(path,JSON.stringify(t)+"\n");
 const r=spawnSync(runner,["verify",path],{encoding:"utf8"});assert.equal(r.status,1,name);console.log(name,r.stderr.trim());
}
writeFileSync(dir+"/summary.json",JSON.stringify(stats,null,2)+"\n");
