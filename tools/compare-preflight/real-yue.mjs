import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {newMatch,submit,trySubmit,restore,encode,perspective,chooseBotAction,checkState} from "../../engine/index.ts";
import {pilotIdentity} from "../../standard/hero-pilot.ts";
import {project,command,certify} from "../../engine/kernel.ts";
import {offerPrograms} from "../../engine/skill-dsl/installed.ts";
import {checkOfferBallots} from "../choice-controls.mjs";
import {offerMatches} from "../../engine/atomic/offer-check.ts";
import {publicVoiceEvents,heroVoiceQueue} from "../../ui/hero-voice.ts";
const version="msgs-2224-classic",mode=pilotIdentity(5,version),dir=".nsh/verify/yue";
const sha=x=>createHash("sha256").update(x).digest("hex"),hostOnly=process.argv.includes("--host-only");
mkdirSync(dir,{recursive:true});
function decide(g,variant){
 const v=perspective(g,g.prompt.actor),index=v.candidates.findIndex(h=>h.versionKey===version);
 if(g.draft&&index>=0)return v.actions[index];
 const q=v.prompt;
 if(variant===95&&g.players[q.actor].general?.versionKey!==version){
  const actor=g.players[q.actor];
  if(q.kind==="play"){
   const equip=v.actions.find(a=>a.type==="play"&&g.scenario.cards[a.card].name==="木牛流马");
   if(equip)return equip;
   const store=v.actions.find(a=>a.type==="activate"&&a.name==="木牛流马");
   if(store&&actor.storage.length<2&&actor.hand.length>1)return store;
  }
  if(q.kind==="pick"&&q.title.startsWith("木牛流马")){
   const i=q.options.findIndex(o=>o.label==="发动木牛流马");
   if(i>=0)return v.actions[i];
   const self=q.options.findIndex(o=>o.target===actor.seat);
   if(self>=0)return v.actions[self];
   const card=q.options.findIndex(o=>o.card!==undefined);
   if(card>=0)return v.actions[card];
  }
  if(q.kind==="pick"&&q.title.startsWith("骁果 ·")&&actor.storage.length>0){
   const i=q.options.findIndex(o=>o.card===actor.equipment.treasure);
   if(i>=0)return v.actions[i];
  }
 }
 if(variant===92&&q.kind==="play"&&g.players[q.actor].general?.versionKey!==version)return v.actions.find(a=>a.type==="end");
 if(q.kind==="pick"&&((variant===91&&q.title.startsWith("骁果 ·"))||(variant===93&&q.title==="骁果"&&g.revision===26)))return v.actions.at(-1);
 if(q.kind==="pick"&&q.title.startsWith("骁果"))return v.actions[0];
 if(variant===94&&q.kind==="pick"&&q.title==="骁果")return v.actions.at(-1);
 return chooseBotAction(v);
}
function run(seed,variant){
 let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]},events=[],neg=[],restores=0,offers=0,cancels=0,payments=0,noGear=0,held=0,installed=0,treasure=0,treasureDetails=[],damage=0,windowChecks=0;
 const qv=heroVoiceQueue([]);qv.reset(version);
 function reject(name,s,t,c,edit){const bad=structuredClone(t);edit(bad);assert.equal(offerMatches(s,bad,c),false,name);assert.throws(()=>certify(s,bad,c));neg.push({name,at:s.revision,bad});}
 function wrongAction(name,s,t,c,index){const badAction={...c,choice:index};assert.equal(offerMatches(s,t,badAction),false,name);assert.throws(()=>certify(s,t,badAction));neg.push({name,at:s.revision,badAction});}
 for(let i=0;i<3000&&m.state.prompt;i++){
  const g=m.state,q=g.prompt,before=project(g),tag=before.pilot.tag,a=decide(g,variant),cm=command(a);
  const isAsk=tag==="costOffer",reply=tag==="costOffer-reply";
  if(isAsk||reply){
   assert.equal(q.kind,"pick");const source=isAsk?q.actor:g.offerCost.source,target=g.turn.seat;
   assert.notEqual(source,target);assert.equal(g.players[source].general.versionKey,version);assert.equal(g.turn.phase,"end");
   const expected=isAsk?g.players[source].hand.filter(id=>g.scenario.cards[id].family==="基本"):[...g.players[target].hand.filter(id=>g.scenario.cards[id].family==="装备"),...Object.values(g.players[target].equipment)];
   assert.deepEqual(q.options.slice(0,-1).map(o=>o.card),expected);assert.deepEqual(before.pilot.paymentChoices,expected);
   for(const p of g.players.filter(p=>p.seat!==q.actor)){const v=perspective(g,p.seat);assert.equal(v.prompt.title,"选择中");assert.equal(v.prompt.options.length,0);assert.equal(v.actions.length,0);assert.equal("hand" in v.players[q.actor],false);}
   for(const x of [{...a,at:a.at-1},{...a,index:9999},{...a,index:-1},{...a,actor:(a.actor+1)%g.players.length}]){const r=trySubmit(m,x);assert.equal(r.accepted,false);assert.equal(encode(r.match),encode(m));}
   const restored=restore(mode,encode(m));assert.equal(encode(restored),encode(m));const n=submit(m,a);assert.equal(encode(submit(restored,a)),encode(n));assert.deepEqual(project(m.state),before);restores++;
   if(isAsk){offers++;if(a.index===expected.length)cancels++;else payments++;}
  }
  const n=submit(m,a),after=project(n.state);checkState(n.state);assert.ok(offerMatches(before,after,cm));trace.moves.push({action:cm,next:after});
  const newEvents=perspective(n.state,0).events.filter(e=>e.seq>g.sequence),feed=publicVoiceEvents(version,newEvents);qv.observe(feed);assert.equal(qv.take(),undefined);
  const cues=feed.filter(x=>x.address?.versionKey===version&&x.address.kind==="skill"),rec=after.pilot.offerOutcomes[0];
  if(isAsk&&a.index===before.pilot.paymentChoices.length){assert.equal(cues.length,0);assert.deepEqual(after.pilot.offerCosts,[]);assert.deepEqual(after.pilot.offerOutcomes,[]);}
  if(after.pilot.tag==="costOffer"&&g.turn.number!==n.state.turn.number||after.pilot.tag==="costOffer"&&tag!=="costOffer"){
   if(!isAsk&&!reply&&after.ticks.some(t=>t.kind===2&&t.value===5)){
    windowChecks++;
    reject("omitted-retained-end-offer",before,after,cm,t=>{t.pilot.tag="";t.pilot.paymentChoices=[];});
    reject("omitted-entire-end-offer",before,after,cm,t=>{t.pilot.tag="";t.pilot.paymentChoices=[];delete t.pilot.offer;});
   }
  }
  if(isAsk&&after.pilot.tag==="costOffer-reply"){
   assert.equal(cues.length,0);reject("wrong-menu-payer",before,after,cm,t=>{t.pilot.offerCosts[0].cost=(t.pilot.offerCosts[0].cost+1)%162;});
   reject("wrong-menu-order",before,after,cm,t=>t.pilot.paymentChoices.push(999));
   reject("missing-payment-window",before,after,cm,t=>delete t.pilot.offer);
   reject("wrong-payment-program",before,after,cm,t=>t.pilot.offer.id=offerPrograms.find(a=>a.when==="action").id);
   reject("wrong-payment-option",before,after,cm,t=>t.pilot.offer.menu[0]=0);
   reject("unbound-payment-cost",before,after,cm,t=>t.pilot.offer.paid=[]);
   if(before.pilot.paymentChoices.length)wrongAction("in-range-wrong-basic",before,after,cm,a.index===0?before.pilot.paymentChoices.length:0);
  }
  if(rec){
   assert.equal(cues.length,1);const x=cues[0],ev=newEvents.find(e=>e.seq===x.seq),branch=rec.branch===1?"equip":"damage";
   assert.deepEqual(x.address,{versionKey:version,kind:"skill",skillId:"sk-2227",sourceId:"printed",branchId:branch});
   assert.equal(ev.actor,rec.source);assert.equal(ev.name,"骁果");
   const at=newEvents.findIndex(e=>e.seq===x.seq);
   if(branch==="damage"){
    damage++;if(isAsk)noGear++;
    assert.deepEqual(newEvents[at+1],{...newEvents[at+1],type:"damage",actor:rec.target,source:rec.source,amount:1,nature:"normal"});
    reject("wrong-damage-index",before,after,cm,t=>t.pilot.offerOutcomes[0].hitIndex=1);
   }else{
    const p=g.players[rec.target],id=rec.gear-1,stored=p.equipment.treasure===id?p.storage:[];
    if(p.hand.includes(id))held++;else installed++;
    if(stored.length){treasure++;treasureDetails.push({at:g.revision,source:rec.source,target:rec.target,card:id,stored:[...stored],prefix:after.transfers.slice(0,stored.length+1)});assert.deepEqual(after.transfers.slice(0,stored.length+1).map(x=>x.id),[...stored,id]);reject("wrong-treasure-order",before,after,cm,t=>[t.transfers[0],t.transfers[1]]=[t.transfers[1],t.transfers[0]]);}
    assert.equal(newEvents[at+1].type,"draw");assert.equal(newEvents[at+1].actor,rec.source);assert.equal(newEvents[at+1].amount,rec.drawn);assert.equal("card" in newEvents[at+1],false);
    reject("wrong-draw-count",before,after,cm,t=>t.pilot.offerOutcomes[0].drawn=2);
    reject("wrong-draw-transfer-span",before,after,cm,t=>t.pilot.offerOutcomes[0].drawEnd=t.pilot.offerOutcomes[0].drawStart);
   }
   for(const [name,fn] of [["wrong-source",t=>t.pilot.offerOutcomes[0].source=rec.target],["wrong-target",t=>t.pilot.offerOutcomes[0].target=rec.source],["wrong-cost",t=>t.pilot.offerOutcomes[0].cost=(rec.cost+1)%162],["wrong-outcome",t=>t.pilot.offerOutcomes[0].branch=rec.branch===1?2:1],["omitted-outcome",t=>t.pilot.offerOutcomes=[]]])reject(name,before,after,cm,fn);
   if(before.pilot.paymentChoices.length)wrongAction("in-range-wrong-outcome",before,after,cm,a.index===0?before.pilot.paymentChoices.length:0);
   events.push({at:g.revision,seq:x.seq,source:rec.source,target:rec.target,branch,paid:rec.cost,gear:rec.gear,drawn:rec.drawn});
  }else assert.equal(cues.length,0);
  m=n;
 }
 assert.ok(m.state.result);const restored=restore(mode,encode(m));assert.deepEqual(project(restored.state),project(m.state));assert.equal(encode(restored),encode(m));assert.ok(offers);
 const raw=JSON.stringify(trace)+"\n";return {raw,trace,neg,summary:{seed,variant,steps:trace.moves.length,result:m.state.result,offers,cancels,payments,noGear,held,installed,treasure,treasureDetails,damage,windowChecks,restores,events,hostNegatives:neg.map(x=>({name:x.name,at:x.at})),save:sha(encode(m)),trace:sha(raw)}};
}
function proof(r){
 const name=r.summary.seed+"-"+r.summary.variant,p=dir+"/"+name+".ndjson";writeFileSync(p,r.raw);
 if(hostOnly)return;
 const exe="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");let x=spawnSync(exe,["verify",p],{encoding:"utf8"});if(x.error)throw x.error;assert.equal(x.status,0,x.stderr);assert.match(x.stdout,/Lean accepted 1 complete match/);
 const seen=new Set();for(const n of r.neg){if(seen.has(n.name))continue;seen.add(n.name);const t=structuredClone(r.trace);if(n.badAction)t.moves[n.at].action=n.badAction;else t.moves[n.at].next=n.bad;const bad=dir+"/negative-"+name+"-"+n.name+".ndjson";writeFileSync(bad,JSON.stringify(t)+"\n");x=spawnSync(exe,["verify",bad],{encoding:"utf8"});if(x.error)throw x.error;assert.equal(x.status,1,x.stdout);assert.ok(x.stderr.includes("rejected after revision "+n.at+","),x.stderr);}
 const out=structuredClone(r.trace),k=out.moves.findIndex(x=>x.action.kind===0&&x.action.stamp>6);assert.ok(k>=0);out.moves[k].action.choice=9999;const bad=dir+"/negative-"+name+"-out-of-range.ndjson";writeFileSync(bad,JSON.stringify(out)+"\n");x=spawnSync(exe,["verify",bad],{encoding:"utf8"});assert.equal(x.status,1,x.stdout);assert.ok(x.stderr.includes("rejected after revision "+k+","),x.stderr);seen.add("out-of-range");
 console.log("YUE_LEAN "+JSON.stringify({name,steps:r.summary.steps,classes:[...seen]}));
}
const cases=[[1,0],[0,0],[1,91],[1,92],[1,93],[17,95],[40,95]];
if(process.argv.includes("--search-treasure")){let matches=0,failed=0,tested=0;for(let seed=0;seed<80&&matches<2;seed++){tested++;try{const r=run(seed,95);if(r.summary.treasure){matches++;console.log("YUE_TREASURE "+JSON.stringify(r.summary));}}catch(e){failed++;console.log("YUE_SEARCH_FAILED "+JSON.stringify({seed,variant:95,message:String(e.message).slice(0,200)}));}}console.log("YUE_TREASURE_SEARCH "+JSON.stringify({tested,failed,matches}));}
else if(process.argv.includes("--search")){for(let seed=0;seed<60;seed++)for(const variant of [0,92,93])try{const r=run(seed,variant);console.log("YUE_SEARCH "+JSON.stringify(r.summary));}catch(e){console.log("YUE_SEARCH_FAILED "+JSON.stringify({seed,variant,message:String(e.message)}));}}
else {
 const runs=[];
 for(const [seed,variant] of cases){
  const r=run(seed,variant);proof(r);runs.push(r.trace);console.log("YUE_REAL "+JSON.stringify(r.summary));
 }
 if(!hostOnly)checkOfferBallots(runs,dir,["price","reply"]);
}
