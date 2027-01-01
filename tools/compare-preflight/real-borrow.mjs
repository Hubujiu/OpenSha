import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {pilotIdentity} from "../../standard/hero-pilot.ts";
import {newMatch,submit,trySubmit,restore,encode,perspective,chooseBotAction,checkState} from "../../engine/index.ts";
import {project,command,certify} from "../../engine/kernel.ts";
import {randomIndex} from "../../engine/zones.ts";
import {recordMatches} from "../../engine/atomic/record-check.ts";
import {obtainable as pool} from "../../engine/atomic/records.ts";
const version="msgs-3664-classic",mode=pilotIdentity(5,version);
const sha=x=>createHash("sha256").update(x).digest("hex");
const out=".nsh/verify/yang-borrow",hostOnly=process.argv.includes("--host-only"),runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");mkdirSync(out,{recursive:true});
function lean(name,trace,reject=false){
 const path=out+"/"+name+".ndjson";writeFileSync(path,JSON.stringify(trace)+"\n");
 if(hostOnly)return;
 const r=spawnSync(runner,["verify",path],{encoding:"utf8"});if(r.error)throw r.error;
 assert.equal(r.status,reject?1:0,r.stderr);console.log((r.stderr+r.stdout).trim());
}
function rejected(m,a){const r=trySubmit(m,a);assert.equal(r.accepted,false);assert.equal(encode(r.match),encode(m));}
function run(seed,policy){
 let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]};const checks=[],neg=[];
 for(let i=0;i<1800&&m.state.prompt;i++){
  const g=m.state,q=g.prompt,v=perspective(g,q.actor),before=project(g);
  const draft=v.candidates.findIndex(h=>h.versionKey===version);
  let a;
  if(g.draft&&draft>=0)a=v.actions[draft];
  const borrow=q.title==="借兵 · 选择其他角色";
  let step,expected;
  if(borrow){
   const all=q.options.flatMap((o,index)=>o.steps[0]?.kind==="recordReply"&&o.steps[0].hit?[{...o.steps[0],index}]:[]);
   assert.equal(all.length,q.options.length);
   const hit=all[0].hit;
   const source=g.events.find(e=>e.seq===hit.seq);
   assert.equal(source?.type,"damage");assert.equal(source.actor,q.actor);assert.equal(source.source,hit.source);assert.equal(source.amount,hit.amount);
   assert.ok(all.every(x=>x.actor===q.actor&&x.hit.seq===hit.seq));
   const expectedTargets=g.players.filter(t=>t.life==="alive"&&t.seat!==q.actor&&t.seat!==hit.source&&pool(g,q.actor,t.seat).length).map(t=>t.seat);
   assert.ok(expectedTargets.length>0);
   assert.deepEqual(all.map(x=>x.target),expectedTargets);
   assert.equal(v.actions.length,expectedTargets.length);
   for(const other of g.players.filter(p=>p.seat!==q.actor)){
    const view=perspective(g,other.seat);assert.equal(view.prompt.options.length,0);assert.equal(view.actions.length,0);
   }
   const options=all.map(x=>{
    const cards=pool(g,q.actor,x.target),copy=structuredClone(g),card=cards[randomIndex(copy,cards.length)];
    return {...x,card,gear:g.scenario.cards[card].effect.kind==="equipment",src:g.players[x.target].hand.includes(card)?3+4*x.target:4+4*x.target};
   });
   expected=policy==="last"?options.at(-1):policy==="gear"?(options.find(x=>x.gear)??options[0]):(options.find(x=>!x.gear)??options[0]);
   step=expected;a=v.actions[step.index];
   // A target is required. The former pass position must be illegal.
   rejected(m,{...a,index:expectedTargets.length});
   rejected(m,{...a,actor:(q.actor+1)%g.players.length});rejected(m,{...a,at:a.at-1});rejected(m,{...a,index:9999});
   const rec=restore(mode,encode(m));assert.deepEqual(rec.state,g);assert.deepEqual(submit(rec,a).state,submit(m,a).state);
  }
  if(!a&&policy==="lightning")a=v.actions.find(x=>x.type==="play"&&g.scenario.cards[x.card]?.name==="闪电");
  a??=chooseBotAction({...v,actions:v.actions.filter(a=>!(a.type==="activate"&&a.name===version+"/sk-3668"))});
  m=submit(m,a);checkState(m.state);const next=project(m.state);trace.moves.push({action:command(a),next});
  if(i===0){
   const x=structuredClone(next);x.pilot.closedDamage=[1];
   assert.equal(recordMatches(before,x,command(a)),false);assert.throws(()=>certify(before,x,command(a)));
   neg.push({name:"foreign-draft-ticket",at:i,next:x});
  }
  if(borrow){
   const events=m.state.events.filter(e=>e.seq>g.sequence),cue=events.filter(e=>e.type==="skill"&&e.origin?.versionKey===version&&e.origin.skillId==="sk-3667");
   assert.ok(m.state.recordJournal?.closed.includes(step.hit.seq));
   assert.equal(cue.length,1);assert.equal(cue[0].origin.branchId,"take");
   assert.ok(events.some(e=>e.type==="reveal"&&e.actor===q.actor&&e.card===expected.card));
   assert.ok(m.state.transfers.some(x=>x.id===expected.card&&x.src===expected.src&&x.dst===3+4*q.actor));
   const variants=[
     ["missing-receipt",x=>x.pilot.acquisitions=[]],
     ["wrong-seq",x=>x.pilot.acquisitions[0].seq++],
     ["not-closed",x=>x.pilot.closedDamage.pop()],
     ["reopen-closed",x=>{x.pilot.pendingDamage.push(step.hit.seq);x.pilot.pendingDamage.sort((a,b)=>a-b);}],
     ["wrong-donor",x=>x.pilot.acquisitions[0].target=step.target===0?2:1],
     ["forged-pass",x=>Object.assign(x.pilot.acquisitions[0],{target:0,card:0,rngBefore:0,rngAfter:0,equip:false})],
     ["changed-history",x=>x.pilot.damageEvidence.find(h=>h.seq===step.hit.seq).source=(step.hit.source??-1)+2],
     ["wrong-card",x=>x.pilot.acquisitions[0].card=x.pilot.acquisitions[0].card===1?2:1],
     ["wrong-rng",x=>x.pilot.acquisitions[0].rngAfter=(x.pilot.acquisitions[0].rngAfter+1)>>>0],
     ["wrong-equip",x=>x.pilot.acquisitions[0].equip=!x.pilot.acquisitions[0].equip],
     ["wrong-route",x=>{const z=x.transfers.find(y=>y.id===expected.card&&y.src===expected.src&&y.dst===3+4*q.actor);z.src=0;}]
   ];
   if(expected.gear)variants.push(["skip-immediate-use",x=>{
     x.pilot.acquisitions[0].equip=false;
     x.pilot.equipmentTickets=x.pilot.equipmentTickets.filter(e=>e.card!==expected.card);
     x.transfers=x.transfers.filter(m=>m.id!==expected.card||m.src===expected.src);
   }]);
   if(next.pilot.equipmentTickets.length)variants.push(
     ["drop-pending-equipment",x=>x.pilot.equipmentTickets=[]],
     ["wrong-pending-equipment-owner",x=>x.pilot.equipmentTickets[0].actor=(x.pilot.equipmentTickets[0].actor+1)%g.players.length]
   );
   // Each class once per complete match. The actual accepted trace remains unchanged.
   for(const [name,mutate] of variants)if(!neg.some(n=>n.name===name)){
     const x=structuredClone(next);mutate(x);assert.equal(recordMatches(before,x,command(a)),false);assert.throws(()=>certify(before,x,command(a)));neg.push({name,at:i,next:x});
   }
   const equipment=Object.values(m.state.players[q.actor].equipment).includes(expected.card);
   checks.push({at:i,hit:step.hit.seq,source:step.hit.source,amount:step.hit.amount,target:step.target,card:expected.card,gear:expected.gear,equipment,src:expected.src,restored:true,publicCues:cue.length});
  }
 }
 if(m.state.result===null||!checks.length)return null;
 assert.equal(new Set(checks.map(c=>c.hit)).size,checks.length,"each real wound offered at most once");
 assert.deepEqual(restore(mode,encode(m)).state,m.state);
 return {trace,neg,summary:{seed,policy,steps:trace.moves.length,checks,negatives:neg.map(n=>n.name),save:sha(encode(m)),trace:sha(JSON.stringify(trace)+"\n"),result:m.state.result}};
}
if(process.argv.includes("--seed12")){
 const r=run(12,"hand");assert.ok(r,"seed12 must finish");
 assert.ok(r.summary.checks.some(x=>x.amount===2&&x.target!==null&&x.publicCues===1),"actual two-point single borrow");
 lean("seed12",r.trace);for(const n of r.neg){const bad=structuredClone(r.trace);bad.moves[n.at].next=n.next;lean("seed12-"+n.name,bad,true);}
 console.log("JIEBING_SEED12 "+JSON.stringify({...r.summary,lean:hostOnly?"not-run":"verified"}));process.exit(0);
}
if(process.argv.includes("--seed-lightning")){
 const r=run(1,"lightning");assert.ok(r,"fixed source-free lightning game must finish");
 assert.ok(r.summary.checks.some(x=>x.source===null&&x.amount===3&&x.target!==null&&x.publicCues===1),"actual three-point source-free single borrow required");
 lean("lightning-source-free",r.trace);for(const n of r.neg){const bad=structuredClone(r.trace);bad.moves[n.at].next=n.next;lean("lightning-source-free-"+n.name,bad,true);}
 console.log("JIEBING_LIGHTNING_FIXED "+JSON.stringify({...r.summary,lean:hostOnly?"not-run":"verified"}));process.exit(0);
}
if(process.argv.includes("--probe-lightning")){
 let found=null,attempted=0,completed=0;
 for(let seed=0;seed<80&&!found;seed++){
  const r=run(seed,"lightning");attempted++;
  if(!r)continue;completed++;
  if(r.summary.checks.some(x=>x.source===null&&x.target!==null)){
    found=r.summary;lean("lightning-source-free",r.trace);for(const n of r.neg){const bad=structuredClone(r.trace);bad.moves[n.at].next=n.next;lean("lightning-source-free-"+n.name,bad,true);}
  }
 }
 console.log("JIEBING_LIGHTNING "+JSON.stringify({attempted,completed,found,lean:hostOnly?"not-run":"verified-found-only"}));process.exit(0);
}
if(process.argv.includes("--seed2")){
 const r=run(2,"hand");assert.ok(r,"seed2 must finish");
 const pendingAt=r.trace.moves.findIndex(m=>m.next.pilot.equipmentTickets.length>0);
 assert.ok(pendingAt>=0,"seed2 actual suspended equipment must reach pending boundary");
 const pending=r.trace.moves[pendingAt].next.pilot.equipmentTickets[0];
 const settledAt=r.trace.moves.findIndex((m,i)=>i>pendingAt&&m.next.transfers.some(x=>x.id===pending.card&&x.src===2));
 assert.ok(settledAt>pendingAt,"seed2 must later resolve exact equipment use");
 const resolution=r.trace.moves[settledAt],exit=resolution.next.transfers.find(x=>x.id===pending.card&&x.src===2);
 assert.ok(!resolution.next.pilot.equipmentTickets.some(x=>x.seq===pending.seq));
 assert.equal(exit.dst,1,"actual seed2 ends during silver-spear inserted attack, before armor application");
 assert.ok(resolution.next.result!==0,"only actual terminal cleanup permits this alive actor's equipment discard");
 assert.equal(resolution.next.people[pending.actor].life,0);
 const before=r.trace.moves[settledAt-1].next,bad=structuredClone(resolution.next);bad.result=0;
 assert.equal(recordMatches(before,bad,resolution.action),false);
 assert.throws(()=>certify(before,bad,resolution.action));
 r.neg.push({name:"nonterminal-equipment-abort",at:settledAt,next:bad});
 r.summary.negatives.push("nonterminal-equipment-abort");
 lean("seed2",r.trace);for(const n of r.neg){const bad=structuredClone(r.trace);bad.moves[n.at].next=n.next;lean("seed2-"+n.name,bad,true);}
 console.log("JIEBING_SEED2 "+JSON.stringify({...r.summary,pendingAt,pending,settledAt,exit,terminalResult:resolution.next.result,lean:hostOnly?"not-run":"verified"}));process.exit(0);
}
if(process.argv.includes("--probe-extra")){
 const found={sourceFree:null,multiple:null};let attempted=0,completed=0;
 for(let seed=0;seed<80&&(!found.sourceFree||!found.multiple);seed++){
   const r=run(seed,"hand");attempted++;
   if(!r)continue;completed++;
   if(!found.sourceFree&&r.summary.checks.some(x=>x.source===null&&x.target!==null)){
     found.sourceFree=r.summary;lean("source-free",r.trace);for(const n of r.neg){const bad=structuredClone(r.trace);bad.moves[n.at].next=n.next;lean("source-free-"+n.name,bad,true);}
   }
   if(!found.multiple&&r.summary.checks.some(x=>x.amount>1&&x.target!==null)){
     found.multiple=r.summary;lean("multi-point",r.trace);for(const n of r.neg){const bad=structuredClone(r.trace);bad.moves[n.at].next=n.next;lean("multi-point-"+n.name,bad,true);}
   }
 }
 console.log("JIEBING_EXTRA "+JSON.stringify({attempted,completed,found,lean:hostOnly?"not-run":"verified-found-only"}));
 process.exit(0);
}
const summaries=[];
for(const policy of ["last","hand","gear"]){
 const found=run(policy==="hand"?1:0,policy);
 assert.ok(found&&(policy!=="gear"||found.summary.checks.some(x=>x.gear&&x.equipment))&&(policy!=="hand"||found.summary.checks.some(x=>x.card!==null&&!x.gear)),"fixed actual completed "+policy+" game and branch required");lean(policy,found.trace);for(const n of found.neg){const bad=structuredClone(found.trace);bad.moves[n.at].next=n.next;lean(policy+"-"+n.name,bad,true);}
 console.log("REAL_JIEBING "+JSON.stringify(found.summary));summaries.push(found.summary);
}
console.log("JIEBING_HOST "+JSON.stringify({games:summaries.length,steps:summaries.reduce((n,s)=>n+s.steps,0),offers:summaries.reduce((n,s)=>n+s.checks.length,0),lean:hostOnly?"not-run":"verified",negativeClasses:summaries.flatMap(s=>s.negatives).length,scope:"exact trial; wound delta and ticket source consistency, random acquisition and transfer; not independent global source or all equipment legality"}));
