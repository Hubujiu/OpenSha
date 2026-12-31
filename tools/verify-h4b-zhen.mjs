import {checkCollectionChoices} from "./choice-controls.mjs";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
import {newMatch,submit,restore,encode,trySubmit,checkState,perspective} from "../engine/index.ts";
import {project,command,authorize,certify} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {zhenHero,luoSkill,qingguoSkill} from "../tests/collection-reference.ts";
import {zhenDecision} from "../tests/h4b-zhen-policy.ts";
import {isBlack} from "../engine/cards.ts";
import {publicVoiceEvents,heroVoiceQueue} from "../ui/hero-voice.ts";
const exempt=s=>s.people.find(p=>p.general===zhenHero.versionKey)?.heldExempt??[];
const dir=".nsh/verify/zhen";mkdirSync(dir,{recursive:true});
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
const mode=pilotIdentity(5,zhenHero.versionKey),stats=[],runs=[];
const sha=s=>createHash("sha256").update(s).digest("hex");
for(const [style,accept] of [["hold",true],["use",true],["hold",false]]){
 let found=false;
 for(let seed=0;seed<30&&!found;seed++){
  let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]},stats0={offers:0,luo:0,dodges:0,black:0,red:0,skips:0,exemptDiscard:0,departed:0,restores:0,selfStarts:0};
  while(m.state.prompt&&trace.moves.length<3000){
   const g=m.state,q=g.prompt,a=zhenDecision(g,accept,style),before=project(g),p=g.players[q.actor],h=g.players.findIndex(p=>p.general?.versionKey===zhenHero.versionKey);
   if(h>=0&&exempt(before).length)
     for(const viewer of g.players)assert.equal("heldExempt" in perspective(g,viewer.seat).players[h],false);
   const offer=before.pilot.collection?.stage==="start",show=before.pilot.collection?.stage==="show";
   if(offer||show){
     assert.equal(perspective(g,(q.actor+1)%5).actions.length,0);
     assert.deepEqual(restore(mode,encode(m)).state,g);stats0.restores++;
   }
   if(offer){
     stats0.offers++;
     if(accept&&q.options[a.index].target===h)stats0.selfStarts++;
   }
   if(q.kind==="discard"&&h===q.actor&&exempt(before).length){
     assert.ok(perspective(g,q.actor).actions.every(x=>x.type!=="discard"||!exempt(before).includes(x.card)));
     stats0.exemptDiscard++;
     assert.throws(()=>authorize(before,{...command(a),costs:[exempt(before)[0]]}));
   }
   const convert=h===q.actor&&a.type==="respond"&&a.as==="闪";
   if(convert){
     assert.ok(p.hand.includes(a.card)&&isBlack(g.scenario.cards[a.card]));
     const red=p.hand.find(id=>!isBlack(g.scenario.cards[id]));
     if(red!==undefined)assert.equal(trySubmit(m,{...a,card:red}).accepted,false);
   }
   m=submit(m,a);checkState(m.state);const after=project(m.state);
   trace.moves.push({action:command(a),next:after});
   if(offer||show||convert){
     assert.equal(trySubmit(m,a).accepted,false);assert.deepEqual(restore(mode,encode(m)).state,m.state);stats0.restores++;
   }
   if(show){
     const id=q.options[a.index].card;
     if(isBlack(g.scenario.cards[id]))stats0.black++;else stats0.red++;
     assert.equal(after.transfers[0].id,id);
     assert.equal(after.transfers[0].dst,isBlack(g.scenario.cards[id])?3+4*h:1);
   }
   if(offer&&accept){
     const live=g.players.filter(p=>p.life==="alive"),i=live.findIndex(p=>p.seat===q.options[a.index].target);
     const order=[...live.slice(i),...live.slice(0,i)].filter(p=>p.seat!==h).slice(0,Math.ceil(live.length/2));
     stats0.skips+=order.length-(after.pilot.collection?.seats.length??0);
   }
   if(show)stats0.skips+=Math.max(0,(before.pilot.collection?.seats.length??0)-1-(after.pilot.collection?.seats.length??0));
   if(before.turn===after.turn)stats0.departed+=exempt(before).filter(id=>!exempt(after).includes(id)).length;
   const events=m.state.events.filter(e=>e.seq>g.sequence),voice=events.filter(e=>e.type==="skill"&&e.origin?.versionKey===zhenHero.versionKey);
   assert.equal(voice.filter(e=>e.origin.skillId===luoSkill.id).length,offer&&accept?1:0);
   assert.equal(voice.filter(e=>e.origin.skillId===qingguoSkill.id).length,convert?1:0);
   for(const e of voice){assert.equal(e.origin.sourceId,"printed");assert.equal(e.origin.branchId,"base");}
   stats0.luo+=voice.filter(e=>e.origin.skillId===luoSkill.id).length;stats0.dodges+=voice.filter(e=>e.origin.skillId===qingguoSkill.id).length;
   const queue=heroVoiceQueue([]);queue.reset("zhen",g.sequence);queue.observe(publicVoiceEvents("zhen",events));assert.equal(queue.take(),undefined);
  }
  const ok=m.state.result&&stats0.offers&&(accept?stats0.black&&stats0.red&&stats0.dodges&&(style==="hold"?stats0.exemptDiscard:stats0.departed):stats0.luo===0&&stats0.dodges===0);
  if(!ok)continue;
  found=true;
  if(style==="hold"&&accept){assert.equal(seed,0,"original full seed0 hold regression must still reach terminal");assert.ok(stats0.exemptDiscard>0);}
  const saved=restore(mode,encode(m));assert.deepEqual(saved.state,m.state);assert.equal(encode(saved),encode(m));
  const tag=accept?style:"decline",path=dir+"/"+tag+".ndjson",data=JSON.stringify(trace)+"\n";writeFileSync(path,data);
  const r=spawnSync(runner,["verify",path],{encoding:"utf8"});assert.equal(r.status,0,r.stderr);
  const result={style,accept,seed,steps:trace.moves.length,result:m.state.result,...stats0,traceSHA:sha(data),saveSHA:sha(encode(m))};
  console.log(r.stdout.trim(),JSON.stringify(result));stats.push(result);runs.push(trace);
 }
 assert.ok(found,"missing terminal "+style+"/"+accept);
}
const t0=runs[0],first=t0.moves.findIndex(m=>m.next.pilot.collection?.stage==="show"),blackMove=t0.moves.findIndex((m,i)=>i>0&&exempt(m.next).length>exempt(t0.moves[i-1].next).length);
for(const [name,i,mutate] of [
 ["wrong-reveal-order",first,m=>m.next.pilot.collection.seats.reverse()],
 ["forged-exempt",first,m=>m.next.people[m.next.owner].heldExempt=[m.next.people[m.next.owner].hand[0]]],
 ["missing-exemption",blackMove,m=>delete m.next.people[m.next.owner].heldExempt],
]){
 assert.ok(i>=0);const t=structuredClone(t0);mutate(t.moves[i]);
 const prev=i===0?t.initial:t.moves[i-1].next;
 assert.throws(()=>certify(prev,t.moves[i].next,t.moves[i].action));
 const path=dir+"/"+name+".ndjson";writeFileSync(path,JSON.stringify(t)+"\n");
 const r=spawnSync(runner,["verify",path],{encoding:"utf8"});assert.equal(r.status,1,name);console.log(name,r.stderr.trim());
}
writeFileSync(dir+"/summary.json",JSON.stringify(stats,null,2)+"\n");
assert.deepEqual(checkCollectionChoices(runs,dir,["start","show"]),{windows:{start:28,show:21},count:134});
