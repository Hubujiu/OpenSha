import {checkClaimChoices} from "./choice-controls.mjs";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
import {newMatch,submit,restore,encode,trySubmit,checkState,perspective} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {mouCao,mouJian,mouQing,mouHu,suitMask,suits} from "../tests/h4b-mou-cao-data.ts";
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
   const tag=b.pilot.tag,own=tag.startsWith("claim-"),choice=b.pilot.claimLedger?.window?.choices[a.index];
   if(own){
    assert.equal(perspective(g,(q.actor+1)%5).actions.length,0);assert.deepEqual(restore(mode,encode(m)).state,g);score.restores++;
   }
   if(tag==="claim-initial")score.initial.push(choice);
   if(tag==="claim-reclaim"){score.recoverOffers++;if(choice===undefined)score.recoveryDecline++;else {score.reclaimed+=b.pilot.claimLedger.window.cards.length;score.draws.push(choice);}}
   if(tag==="claim-debit"&&a.index===0)score.reduce++;
   if(tag==="claim-pay"){if(choice!==undefined)score.qing++;else score.qingDecline++;}
   if(tag==="claim-suit"){
    const i=b.pilot.claimLedger.window.target,n=g.players[i].hand.filter(id=>g.scenario.cards[id].suit===suits[choice]).length;
    if(n<b.pilot.claimLedger.window.paid.length)score.suitDamage++;else score.suitNoDamage++;
   }
   if(tag==="claim-credit"&&a.index===0)score.gained++;
   if(tag==="claim-redirect"){assert.equal(score.role,"主公");if(choice===0)score.guardDecline++;else score.guard++;}
   m=submit(m,a);checkState(m.state);const t=project(m.state);trace.moves.push({action:command(a),next:t});
   if(own){assert.equal(trySubmit(m,a).accepted,false);assert.deepEqual(restore(mode,encode(m)).state,m.state);score.restores++;}
   if(tag==="claim-pay"&&choice!==undefined){
    const ids=g.players[h].hand.filter(id=>suitMask(choice).includes(g.scenario.cards[id].suit));
    assert.deepEqual(t.pilot.claimLedger.window.paid,ids);
   }
   const events=m.state.events.filter(e=>e.seq>g.sequence),voice=events.filter(e=>e.type==="skill"&&e.origin?.versionKey===mouCao.versionKey);
   if(h>=0)assert.deepEqual(t.pilot.applied.map(r=>({source:r.source,target:r.target,amount:r.amount,turn:r.turn})),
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
assert.deepEqual(checkClaimChoices(runs,dir,["initial","reclaim","debit","pay","inspect","suit","credit","redirect"]),
  {windows:{initial:4,pay:25,inspect:15,suit:15,redirect:11,reclaim:13,debit:4,credit:6},count:162});
const t0=runs[0],idx=t0.moves.findIndex(m=>m.next.pilot.tag==="claim-initial"),paid=t0.moves.findIndex(m=>m.next.pilot.tag==="claim-inspect"),
 claim=t0.moves.findIndex(m=>m.next.pilot.claimLedger?.consumed.some(r=>r.reason==="accept")),
 ticket=t0.moves.findIndex(m=>m.next.pilot.claimLedger?.created.length),guard=t0.moves.findIndex(m=>m.next.pilot.tag==="claim-redirect");
for(const [name,i,mutate] of [
 ["spent-twice",claim,m=>{const x=m.next.pilot.claimLedger.consumed;x.push({...x.find(r=>r.reason==="accept")});}],
 ["false-decline",claim,m=>m.next.pilot.claimLedger.consumed.find(r=>r.reason==="accept").reason="decline"],
 ["foreign-consumer",claim,m=>m.next.pilot.claimLedger.consumed.find(r=>r.reason==="accept").owner=9],
 ["lost-consumption",claim,m=>m.next.pilot.claimLedger.consumed=[]],
 ["changed-debit",claim,m=>m.next.pilot.claimLedger.seats[0].meter--],
 ["wrong-credit-program",idx,m=>m.next.pilot.claimLedger.window.id++],
 ["lost-charge",idx+1,m=>m.next.pilot.claimLedger.note=null],
 ["foreign-ticket",ticket,m=>m.next.pilot.claimLedger.created[0].owner=9],
 ["reused-injury",ticket,m=>m.next.pilot.applied.push({...m.next.pilot.applied[0]})],
 ["missing-injury",ticket,m=>m.next.pilot.applied=[]],
 ["wrong-card",ticket,m=>m.next.pilot.claimLedger.created[0].cards.push(999)],
 ["wrong-choice",paid,m=>m.next.pilot.claimLedger.note.choice++],
 ["forged-repayment",paid,m=>m.next.pilot.claimLedger.window.paid.reverse().push(999)],
 ["premature-lock",guard,m=>m.next.pilot.claimLedger.seats[0].round=m.next.round],
 ["lost-intercept",guard,m=>m.next.pilot.claimLedger.window.hit=null],
 ["forged-mark",idx,m=>m.next.pilot.claimLedger.seats[0].meter=2],
 ["wrong-suit-payment",paid,m=>m.next.pilot.claimLedger.window.paid=[]],
 ["forged-damage-ticket",ticket,m=>m.next.pilot.claimLedger.created[0].amount++],
 ["guard-wrong-faction",guard,m=>m.next.pilot.claimLedger.window.choices[0]=m.next.actor+1],
]){
 assert.ok(i>=0);const t=structuredClone(t0);mutate(t.moves[i]);const prev=i===0?t.initial:t.moves[i-1].next;
 assert.throws(()=>certify(prev,t.moves[i].next,t.moves[i].action));const path=dir+"/"+name+".ndjson";writeFileSync(path,JSON.stringify(t)+"\n");
 const r=spawnSync(runner,["verify",path],{encoding:"utf8"});assert.equal(r.status,1,name);console.log(name,r.stderr.trim());
}
writeFileSync(dir+"/summary.json",JSON.stringify(stats,null,2)+"\n");
