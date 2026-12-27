import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
import {newMatch,submit,restore,encode,trySubmit,checkState,perspective} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {mouCao,mouJian,mouQing,mouHu,suitMask,suits} from "../engine/abilities/h4b-mou-cao-binding.ts";
import {mouCaoDecision} from "../tests/h4b-mou-cao-policy.ts";
import {publicVoiceEvents,heroVoiceQueue} from "../ui/hero-voice.ts";
const dir=".nsh/verify/mou-cao";mkdirSync(dir,{recursive:true});
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
const mode=pilotIdentity(5,mouCao.versionKey),stats=[],runs=[];
const sha=s=>createHash("sha256").update(s).digest("hex");
for(const [initial,approve,positive,lord] of [[2,true,true,true],[1,true,false,false],[0,true,true,false],[2,false,false,true]]){
 let found=false;
 for(let seed=0;seed<70&&!found;seed++){
  let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]},
      score={initial:[],recoverOffers:0,reclaimed:0,draws:[],recoveryDecline:0,reduce:0,qing:0,qingDecline:0,suitDamage:0,suitNoDamage:0,gained:0,guard:0,guardDecline:0,restores:0,origins:[],role:""};
  while(m.state.prompt&&trace.moves.length<3000){
   const g=m.state,q=g.prompt,a=mouCaoDecision(g,initial,approve,positive),b=project(g),h=g.players.findIndex(p=>p.general?.versionKey===mouCao.versionKey);
   if(h>=0){score.role=g.players[h].role;if(!g.draft&&(score.role==="主公")!==lord)break;}
   const tag=b.pilot.tag,own=tag.startsWith("mou-"),choice=b.pilot.mouMenus[a.index];
   if(own){
    assert.equal(perspective(g,(q.actor+1)%5).actions.length,0);assert.deepEqual(restore(mode,encode(m)).state,g);score.restores++;
   }
   if(tag==="mou-init")score.initial.push(choice);
   if(tag==="mou-recover"){score.recoverOffers++;if(choice===undefined)score.recoveryDecline++;else {score.reclaimed+=b.pilot.mouCards.length;score.draws.push(choice);}}
   if(tag==="mou-reduce"&&a.index===0)score.reduce++;
   if(tag==="mou-qingPay"){if(choice!==undefined)score.qing++;else score.qingDecline++;}
   if(tag==="mou-qingSuit"){
    const i=b.pilot.mouTarget-1,n=g.players[i].hand.filter(id=>g.scenario.cards[id].suit===suits[choice]).length;
    if(n<b.pilot.mouPaid.length)score.suitDamage++;else score.suitNoDamage++;
   }
   if(tag==="mou-qingGain"&&a.index===0)score.gained++;
   if(tag==="mou-guard"){assert.equal(score.role,"主公");if(choice===0)score.guardDecline++;else score.guard++;}
   m=submit(m,a);checkState(m.state);const t=project(m.state);trace.moves.push({action:command(a),next:t});
   if(own){assert.equal(trySubmit(m,a).accepted,false);assert.deepEqual(restore(mode,encode(m)).state,m.state);score.restores++;}
   if(tag==="mou-qingPay"&&choice!==undefined){
    const ids=g.players[h].hand.filter(id=>suitMask(choice).includes(g.scenario.cards[id].suit));
    assert.deepEqual(t.pilot.mouPaid,ids);
   }
   const events=m.state.events.filter(e=>e.seq>g.sequence),voice=events.filter(e=>e.type==="skill"&&e.origin?.versionKey===mouCao.versionKey);
   if(h>=0)assert.deepEqual(t.pilot.mouDamage.map(r=>({source:r.source,target:r.target,amount:r.amount,turn:r.turn})),
     events.filter(e=>e.type==="damage").map(e=>({source:e.source,target:e.actor,amount:e.amount,turn:e.turn})));
   for(const e of voice){assert.ok([mouJian.id,mouQing.id,mouHu.id].includes(e.origin.skillId));assert.equal(e.origin.sourceId,"printed");score.origins.push(e.origin.skillId+"/"+e.origin.branchId);}
   const queue=heroVoiceQueue([]);queue.reset("cao",g.sequence);queue.observe(publicVoiceEvents("cao",events));assert.equal(queue.take(),undefined);
  }
  const ok=m.state.result&&score.initial[0]===initial&&(approve?
    score.recoverOffers&&score.draws.length&&score.qing&&(positive?score.suitDamage:score.suitNoDamage)&&(lord?score.guard:!score.guard)&&
    (initial===2?score.draws.includes(2):initial===1?score.draws.includes(1):score.draws.includes(0)):
    score.recoveryDecline&&score.qingDecline&&score.guardDecline&&!score.guard);
  if(!ok)continue;
  found=true;assert.equal(encode(restore(mode,encode(m))),encode(m));
  const path=dir+"/"+initial+"-"+Number(approve)+".ndjson",data=JSON.stringify(trace)+"\n";writeFileSync(path,data);
  const r=spawnSync(runner,["verify",path],{encoding:"utf8"});assert.equal(r.status,0,r.stderr);
  const result={initial,approve,positive,lord,seed,steps:trace.moves.length,result:m.state.result,...score,traceSHA:sha(data),saveSHA:sha(encode(m))};
  console.log(r.stdout.trim(),JSON.stringify(result));stats.push(result);runs.push(trace);
 }
 assert.ok(found,"missing complete acceptance "+initial+"/"+approve);
}
const t0=runs[0],idx=t0.moves.findIndex(m=>m.next.pilot.tag==="mou-init"),paid=t0.moves.findIndex(m=>m.next.pilot.tag==="mou-qingLook"),
 ticket=t0.moves.findIndex(m=>m.next.pilot.mouCreated.length),guard=t0.moves.findIndex(m=>m.next.pilot.tag==="mou-guard");
for(const [name,i,mutate] of [
 ["forged-mark",idx,m=>m.next.pilot.mouMarks=2],
 ["wrong-suit-payment",paid,m=>m.next.pilot.mouPaid=[]],
 ["forged-damage-ticket",ticket,m=>m.next.pilot.mouCreated[0].amount++],
 ["guard-wrong-faction",guard,m=>m.next.pilot.mouMenus[0]=m.next.actor+1],
]){
 assert.ok(i>=0);const t=structuredClone(t0);mutate(t.moves[i]);const prev=i===0?t.initial:t.moves[i-1].next;
 assert.throws(()=>certify(prev,t.moves[i].next,t.moves[i].action));const path=dir+"/"+name+".ndjson";writeFileSync(path,JSON.stringify(t)+"\n");
 const r=spawnSync(runner,["verify",path],{encoding:"utf8"});assert.equal(r.status,1,name);console.log(name,r.stderr.trim());
}
writeFileSync(dir+"/summary.json",JSON.stringify(stats,null,2)+"\n");
