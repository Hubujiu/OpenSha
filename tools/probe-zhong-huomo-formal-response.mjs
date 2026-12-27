// Actual independent Huomo pre-publish availability and borrow-use trial.
import assert from "node:assert/strict";
import {writeFileSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
const replayDir=process.argv[3];if(replayDir)mkdirSync(replayDir,{recursive:true});
const digest=s=>createHash("sha256").update(s).digest("hex");
const witness=[];
let carry;
import {newMatch,chooseBotAction,submit,trySubmit,perspective,restore,encode,checkState} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {responses} from "../engine/rules.ts";
import {zuodingHold,zuodingLedger,delayedZuodingOK,deadZuodingQuiescent} from "../engine/abilities/h4c-zhong-zuoding-check.ts";
let delayedSource,delayedChecked,delayedChoice,deadPlayEntry;
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {huomoSkill,zuodingSkill,zhongHero} from "../engine/abilities/h4c-zhong-binding.ts";
import {huomoForms,huomoBudget} from "../engine/abilities/h4c-zhong-huomo-model.ts";
const ver=zhongHero.versionKey,mode=pilotIdentity(5,ver),via=huomoSkill.key;
const counts={games:0,steps:0,response:0,evade:0,rescue:0,selfPeach:0,selfWine:0,otherPeach:0,evadeEffects:0,healEffects:0,saved:0,evadeNoImmediateDamage:0,duelBlocked:0,invasionBlocked:0,borrowObserved:0,topExit:0,restores:0,negative:0,closed:0,onlyEvade:0,onlyRescue:0,onlyBorrow:0,onlyPass:0,onlyAccept:0,borrowUsed:0,borrowHit:0};
const samples={},rows=[],unavailable=[];
const isHuomo=a=>(a.type==="play"||a.type==="respond")&&a.via===via;
for(let seed=1;seed<=128;seed++){
 let m=newMatch(mode,seed),selected=false,steps=0,used=0;
 if(!m.state.draft?.pool.flat().some(h=>h.versionKey===ver)){unavailable.push(seed);continue;}
 const trace={initial:project(m.state),moves:[]};
 const receipts=new Map(),top=new Map(),closed=new Set();
 while(m.state.prompt&&steps<5000){
   const g=m.state,q=g.prompt,v=perspective(g,q.actor),hero=g.players.find(p=>p.general?.versionKey===ver);
   const i=v.candidates.findIndex(h=>h.versionKey===ver);
   let a;
   if(g.draft&&i>=0){a=v.actions[i];assert.deepEqual(v.candidates[i].skills,[huomoSkill.key,zuodingSkill.key]);selected=true;}
   else if(hero?.seat===q.actor&&q.kind==="duel"){
     const costs=[...hero.hand,...Object.values(hero.equipment)].filter(id=>{const c=g.scenario.cards[id];return c.family!=="基本"&&(c.suit==="♠"||c.suit==="♣");});
     if(costs.length){assert.ok(!v.actions.some(isHuomo));for(const cost of costs)assert.deepEqual(huomoForms(g,hero.seat,cost),[]);
       const bad=trySubmit(m,{actor:q.actor,at:g.revision,type:"respond",card:costs[0],as:"杀",via});assert.equal(bad.accepted,false);assert.equal(encode(bad.match),encode(m));counts.negative++;
       counts[q.invasion?"invasionBlocked":"duelBlocked"]++;samples[q.invasion?"invasionBlocked":"duelBlocked"]??={seed,actor:q.actor,turn:g.turn.number,cost:costs[0]};
     }
     a=chooseBotAction(v);
   }else if(hero?.seat===q.actor&&(q.kind==="evade"||q.kind==="rescue"||q.kind==="borrow")){
     const choices=v.actions.filter(isHuomo),ordinary=v.actions.filter(a=>a.type==="respond"&&!isHuomo(a));
     const beforePublish=responses({...g,prompt:null},q).filter(isHuomo);
     assert.deepEqual(beforePublish,choices);
     const only=choices.length>0&&!ordinary.length;
     if(q.kind==="borrow")counts.borrowObserved++;
     if(only){const key=q.kind==="evade"?"onlyEvade":q.kind==="rescue"?"onlyRescue":"onlyBorrow";counts[key]++;samples[key]??={seed,revision:g.revision,prompt:q.kind,actor:q.actor,choices:choices.length,ordinary:0};}
     if(only&&!counts.onlyPass&&q.kind!=="borrow"){a=v.actions.find(a=>a.type==="pass");assert.ok(a);counts.onlyPass++;samples.onlyPass={seed,revision:g.revision,prompt:q.kind,actor:q.actor};}
     else if(q.kind==="borrow")a=choices.find(x=>x.as==="杀")??choices[0]??chooseBotAction(v);
     else if(q.kind==="evade")a=choices.find(x=>x.as==="闪")??chooseBotAction(v);
     else if(q.target===q.actor)a=choices.find(x=>x.as===(!counts.selfWine?"酒":"桃"))??choices[0]??chooseBotAction(v);
     else a=choices.find(x=>x.as==="桃")??chooseBotAction(v);
     if(only&&isHuomo(a)){counts.onlyAccept++;samples.onlyAccept??={seed,revision:g.revision,prompt:q.kind,actor:q.actor,choice:a.as};}
   }else if(q.kind==="play"&&hero?.life==="alive"&&q.actor!==hero.seat&&v.actions.some(x=>x.type==="play"&&x.target===hero.seat&&g.scenario.cards[x.card].name==="借刀杀人")){
     a=v.actions.find(x=>x.type==="play"&&x.target===hero.seat&&g.scenario.cards[x.card].name==="借刀杀人");
   }else if(q.kind==="play"&&hero?.seat===q.actor&&!hero.equipment.weapon&&v.actions.some(x=>x.type==="play"&&!x.as&&g.scenario.cards[x.card].effect.kind==="equipment"&&g.scenario.cards[x.card].effect.slot==="weapon")){
     a=v.actions.find(x=>x.type==="play"&&!x.as&&g.scenario.cards[x.card].effect.kind==="equipment"&&g.scenario.cards[x.card].effect.slot==="weapon");
   }else if(q.kind==="play"&&hero?.life==="alive"&&q.actor!==hero.seat&&(!counts.selfWine||!counts.selfPeach)){
     a=v.actions.find(x=>x.type==="play"&&!x.as&&x.target===hero.seat&&g.scenario.cards[x.card].name.endsWith("杀"))??chooseBotAction(v);
   }else{
     const ordinary=v.actions.filter(x=>!isHuomo(x));a=chooseBotAction({...v,actions:ordinary});
   }
   const h=a.type==="respond"&&a.via===via,before=project(g);
   if(h){
     assert.ok(q.kind==="evade"||q.kind==="rescue"||q.kind==="borrow");assert.ok(!g.turn.flags.includes(huomoBudget(q.actor,a.as)));
     assert.equal(before.pilot.huomoDemand,q.kind==="evade"?2:q.kind==="borrow"?3:4);
     const target=q.kind==="evade"?q.actor:q.target;assert.equal(before.pilot.huomoTarget,target+1);
     if(q.kind==="rescue"&&q.target!==q.actor)assert.equal(a.as,"桃");
     for(const forged of [{...a,at:g.revision+1},{...a,materials:[a.card]},{...a,as:q.kind==="evade"?"杀":"闪"}]){
       const reject=trySubmit(m,forged);assert.equal(reject.accepted,false);assert.equal(encode(reject.match),encode(m));counts.negative++;
     }
   }
   try{m=submit(m,a);checkState(m.state);}catch(e){console.error("HUOMO_RESPONSE_ERROR "+JSON.stringify({seed,revision:g.revision,action:command(a),prompt:q.kind,error:String(e)}));throw e;}
   steps++;
   const next=project(m.state),cmd=command(a);
   if(seed===29&&g.revision===17){assert.equal(cmd.kind,2);assert.deepEqual(cmd.costs,[123]);assert.ok(next.pilot.zhongQueued.some(z=>z.token===17&&z.card===123));delayedSource={seed,before,action:cmd,next};witness.push(delayedSource);}
   if(seed===29&&g.revision===18){const w=next.pilot.zhongChecked[0];assert.ok(w&&w.token===17&&w.card===123&&w.offered);assert.equal(q.title,"集智");assert.ok(delayedZuodingOK(before,next,cmd,w));assert.equal(zuodingHold(before,next,cmd),0);assert.ok(zuodingLedger(before,next,cmd));assert.deepEqual(restore(mode,encode(m)).state,m.state);delayedChecked={seed,before,action:cmd,next};witness.push(delayedChecked);}
   if(seed===30&&g.revision===247){assert.ok(deadZuodingQuiescent(before,next));assert.equal(zuodingHold(before,next,cmd),0);assert.ok(zuodingLedger(before,next,cmd));assert.equal(next.pilot.zhongDamage.length,1);assert.equal(next.pilot.zhongDamage[0].turn,before.turn);assert.equal(next.pilot.zhongDamage[0].phase,3);assert.equal(next.turn,before.turn+1);assert.deepEqual(restore(mode,encode(m)).state,m.state);deadPlayEntry={seed,before,action:cmd,next};witness.push(deadPlayEntry);console.log("ZUODING_DEAD_ENTRY_SUPPORTED "+JSON.stringify({seed,stamp:cmd.stamp,previousTurn:before.turn,turn:next.turn,deathBefore:before.people.find(p=>p.general===ver).life,deathAfter:next.people.find(p=>p.general===ver).life,damage:next.pilot.zhongDamage,ticks:next.ticks}));}
   if(seed===29&&g.revision===19){assert.equal(q.title,"佐定 · 选择摸牌者");assert.ok(next.pilot.zhongJournal.some(j=>j.token===17&&j.card===123));delayedChoice={seed,before,action:cmd,next};witness.push(delayedChoice);console.log("ZUODING_DELAYED_SUPPORTED "+JSON.stringify({seed,source:delayedSource.next.pilot.zhongQueued[0],sourceCommand:delayedSource.action,blocker:delayedChecked.action,check:delayedChecked.next.pilot.zhongChecked[0],choice:cmd,journal:next.pilot.zhongJournal[0]}));}
   if(replayDir)trace.moves.push({action:cmd,next});
   if(witness.length===0||before.pilot.huomoActive.length||next.pilot.huomoIssued.length||next.pilot.huomoClosed.length)witness.push({seed,before,action:cmd,next});
   if(!carry&&cmd.choice!==2658&&before.turn===next.turn&&before.flags.some(f=>f.startsWith("huomo/"))){carry={seed,before,action:cmd,next};witness.push(carry);}
   if(samples.onlyPass?.seed===seed&&samples.onlyPass.revision===g.revision){assert.equal(a.type,"pass");assert.deepEqual(next.pilot.huomoIssued,[]);assert.deepEqual(next.pilot.huomoEffects,[]);assert.ok(!m.state.events.filter(e=>e.seq>g.sequence).some(e=>e.sourceId===via));}
   if(h){
     const r=next.pilot.huomoIssued[0];assert.ok(r);assert.equal(r.actor,a.actor);assert.equal(r.name,a.as);assert.equal(r.mode,q.kind);assert.equal(r.target,q.kind==="evade"?q.actor:q.target);
     assert.equal(r.need,q.kind==="evade"?(q.attack.needed??1):0);
     const move=next.transfers.find(x=>x.id===r.cost);assert.ok(move&&move.dst===0&&move.src===r.src&&!move.bottom);
     const events=m.state.events.filter(e=>e.seq>g.sequence);
     const ve=events.find(e=>e.type===(q.kind==="evade"?"virtualRespond":"virtualPlay")&&e.sourceId===via);
     assert.ok(ve);assert.equal("card" in ve,false);assert.equal(ve.target,r.target);assert.equal(ve.name,r.name);
     assert.ok(events.some(e=>e.type==="skill"&&e.origin?.versionKey===ver&&e.origin.skillId===huomoSkill.id&&e.origin.branchId===(a.as==="闪"?"evade":a.as==="酒"?"wine":a.as==="桃"?"peach":a.as==="火杀"?"fire":a.as==="雷杀"?"thunder":"slash")));
     assert.ok(!next.receipts.some(x=>x.id===r.cost));receipts.set(r.token,r);top.set(r.cost,r.token);
     counts.response++;used++;if(q.kind==="borrow"){counts.borrowUsed++;samples.borrowUsed??={seed,receipt:r,payment:move,virtual:ve};}else counts[q.kind]++;
     if(q.kind==="rescue")counts[q.target===q.actor?(a.as==="酒"?"selfWine":"selfPeach"):"otherPeach"]++;
     if(q.kind==="evade")samples.evade??={seed,receipt:r,payment:move,virtual:ve};
     else if(q.kind==="rescue")samples[q.target===q.actor?(a.as==="酒"?"selfWine":"selfPeach"):"otherPeach"]??={seed,receipt:r,payment:move,virtual:ve};
     const packed=JSON.parse(encode(m));assert.ok(packed.moves.some(r=>r[2]===11));assert.deepEqual(restore(mode,encode(m)).state,m.state);counts.restores++;
   }
   for(const hit of next.pilot.huomoHits){const r=receipts.get(hit.token);assert.ok(r&&r.mode==="borrow");assert.equal(hit.source,r.actor);assert.equal(next.people[hit.target].changes[hit.index].kind,0);counts.borrowHit++;samples.borrowHit??={seed,receipt:r,hit};}
   for(const e of next.pilot.huomoEffects){
     const r=receipts.get(e.token);assert.ok(r);assert.equal(e.actor,r.actor);assert.equal(e.target,r.target);
     if(e.kind==="evade"){
       assert.equal(r.mode,"evade");assert.equal(e.index,r.need);assert.equal(e.amount,1);counts.evadeEffects++;
       if(!next.people[e.target].changes.some(d=>d.kind===0)){counts.evadeNoImmediateDamage++;samples.evadeNoImmediateDamage??={seed,receipt:r,effect:e};}
     }else{
       assert.equal(r.mode,"rescue");assert.equal(e.kind,"heal");
       if(e.amount){const delta=next.people[e.target].changes[e.index];assert.equal(delta.kind,2);assert.equal(delta.amount,e.amount);counts.healEffects++;
         if(next.people[e.target].life===0){counts.saved++;samples.saved??={seed,receipt:r,effect:e,hp:next.people[e.target].hp};}}
     }
     for(const change of [b=>b.pilot.huomoEffects[0].amount++,b=>b.pilot.huomoEffects[0].target=(e.target+1)%b.people.length]){
       const bad=structuredClone(next);change(bad);assert.throws(()=>certify(before,bad,cmd));counts.negative++;
     }
   }
   for(const token of next.pilot.huomoClosed){assert.ok(receipts.has(token));assert.ok(!closed.has(token));closed.add(token);counts.closed++;}
   for(const x of next.transfers)if(x.src===0&&top.has(x.id)){const token=top.get(x.id);top.delete(x.id);counts.topExit++;samples.topExit??={seed,token,move:x};}
 }
 assert.ok(selected&&m.state.result!==null);assert.equal(receipts.size,closed.size);assert.deepEqual(restore(mode,encode(m)).state,m.state);
 if(replayDir){assert.equal(trace.moves.length,steps);const bytes=JSON.stringify(trace)+"\n";const path=replayDir+"/response-"+seed+".ndjson";writeFileSync(path,bytes);console.log("HUOMO_FULL_TRACE "+JSON.stringify({seed,path,steps,used,raw:digest(bytes),save:digest(encode(m))}));}
 counts.games++;counts.steps+=steps;rows.push({seed,steps,used});
 if(counts.onlyEvade&&counts.onlyRescue&&counts.onlyPass&&counts.onlyAccept&&counts.borrowUsed&&counts.borrowHit&&counts.duelBlocked&&counts.invasionBlocked)break;
}
console.log("HUOMO_AVAILABILITY_REAL "+JSON.stringify({counts,samples,rows,unavailable,missing:["evadeEffects","healEffects","selfPeach","selfWine","otherPeach","saved","duelBlocked","invasionBlocked","topExit","onlyEvade","onlyRescue","onlyPass","onlyAccept","borrowObserved","borrowUsed","borrowHit"].filter(k=>!counts[k]),scope:"real virtual-only response, explicit before-publish pure enum, real pass and acceptance and borrow where observed; pure duel/invasion rejected; no formal wire or whole hero acceptance",lean:"not-run"}));
const sample=witness.find(x=>x.next.pilot.huomoIssued.length&&x.next.pilot.huomoEffects.length), ordinary=witness[0];
assert.ok(sample&&ordinary&&!ordinary.next.pilot.huomoIssued.length);
const borrow=witness.find(x=>x.next.pilot.huomoIssued[0]?.mode==="borrow");assert.ok(borrow);
const negative=[];
for(const [label,change] of [
 ["wrong-cost",x=>x.next.pilot.huomoIssued[0].cost++],
 ["wrong-source",x=>x.next.pilot.huomoIssued[0].src++],
 ["wrong-token",x=>x.next.pilot.huomoIssued[0].token++],
 ["wrong-mode",x=>x.next.pilot.huomoIssued[0].mode="active"],
 ["wrong-need",x=>x.next.pilot.huomoIssued[0].need++],
 ["wrong-target",x=>x.next.pilot.huomoIssued[0].target=(x.next.pilot.huomoIssued[0].target+1)%x.next.people.length],
 ["missing-issue",x=>x.next.pilot.huomoIssued=[]],
 ["missing-price",x=>x.next.transfers=x.next.transfers.filter(m=>m.id!==x.action.costs[0])],
 ["wrong-bottom",x=>x.next.transfers.find(m=>m.id===x.action.costs[0]).bottom=true],
 ["wrong-effect",x=>x.next.pilot.huomoEffects[0].amount++],
 ["missing-close",x=>{x.next.pilot.huomoClosed=[];x.next.pilot.huomoActive=[];}],
 ["used-name",x=>x.before.flags.push(huomoBudget(x.action.actor,x.action.name))],
 ["wrong-demand",x=>x.before.pilot.huomoDemand=0],
 ["wrong-owner",x=>x.action.actor=(x.action.actor+1)%x.before.people.length]
]){const a=structuredClone(sample);change(a);negative.push({label,pair:a});}
for(const [label,change] of [
 ["borrow-fake-mode",x=>x.before.borrowUse=false],
 ["borrow-target-self",x=>x.before.pilot.huomoTarget=x.before.actor+1],
 ["borrow-target-zero",x=>x.before.pilot.huomoTarget=0],
 ["borrow-issue-target",x=>x.next.pilot.huomoIssued[0].target=(x.next.pilot.huomoIssued[0].target+1)%x.next.people.length]
]){const a=structuredClone(borrow);change(a);negative.push({label,pair:a});}
assert.ok(carry);
for(const [label,change] of [
 ["budget-remove",x=>x.next.flags=x.next.flags.filter(f=>!f.startsWith("huomo/"))],
 ["budget-forge",x=>x.next.flags.push("huomo/99/杀")]
]){const a=structuredClone(carry);change(a);assert.throws(()=>certify(a.before,a.next,a.action));negative.push({label,pair:a});}
assert.ok(delayedSource&&delayedChecked&&delayedChoice,"fixed observed delayed source did not complete");
for(const [label,change] of [
 ["duplicate-consumption",x=>x.next.pilot.zhongConsumed.push(structuredClone(x.next.pilot.zhongConsumed[0]))],
 ["wrong-actor",x=>x.action.actor=(x.action.actor+1)%x.before.people.length],
 ["replaced-physical-source",x=>x.before.pilot.zhongSources[0].card=(x.before.pilot.zhongSources[0].card+1)%162],
 ["cross-phase",x=>x.next.phase=4],
 ["forged-health",x=>x.next.people[x.action.actor].changes.push({kind:0,amount:1})],
 ["wrong-rule",x=>x.before.book.find(r=>r.id===2).id=999999],
 ["wrong-source-event",x=>x.before.journal[0].begin.event.card=(x.before.journal[0].begin.event.card+1)%162],
 ["wrong-answer",x=>x.next.journal[0].step.label.answer.yes=false],
 ["wrong-draw-top",x=>x.next.transfers[0].id=(x.next.transfers[0].id+1)%162],
 ["wrong-source-token",x=>x.before.pilot.zhongSources[0].token++]
]){const a=structuredClone(delayedChecked);change(a);assert.notEqual(zuodingHold(a.before,a.next,a.action),0,label);assert.throws(()=>certify(a.before,a.next,a.action));negative.push({label:"zuoding-delay-"+label,pair:a});}
assert.ok(deadPlayEntry,"fixed actual dead-hero play entry did not pass");
for(const [label,change] of [
 ["pending-source",x=>x.before.pilot.zhongSources=[structuredClone(delayedSource.next.pilot.zhongQueued[0])]],
 ["pending-menu",x=>x.before.pilot.zhongOffer=[structuredClone(delayedChecked.next.pilot.zhongOffer[0])]],
 ["revived",x=>{const p=x.next.people.find(p=>p.general===ver);p.life=0;p.hp=1;p.changes.push({kind:2,amount:1});}],
 ["living-cross",x=>{for(const f of [x.before,x.next]){const p=f.people.find(p=>p.general===ver);p.life=0;p.hp=1;}}],
 ["dying-cross",x=>{const p=x.before.people.find(p=>p.general===ver);p.life=1;}]
]){const a=structuredClone(deadPlayEntry);change(a);assert.equal(deadZuodingQuiescent(a.before,a.next),false,label);assert.equal(zuodingHold(a.before,a.next,a.action),1,label);assert.throws(()=>certify(a.before,a.next,a.action));negative.push({label:"zuoding-dead-"+label,pair:a});}
const fields=["huomoDemand","huomoTarget","huomoNeed","huomoActive","huomoIssued","huomoClosed","huomoHits","huomoEffects","huomoResolved"];
const wire=[ordinary.before,ordinary.next,sample.before,sample.next,borrow.before,borrow.next];
const missing=[];
for(const [i,frame] of wire.entries())for(const field of fields){const bad=structuredClone(frame);delete bad.pilot[field];missing.push({label:i+"/"+field,frame:bad});}
writeFileSync(process.argv[2]??"huomo-response-wire.json",JSON.stringify({cases:witness,negative,wire,missing}));
console.log("HUOMO_WIRE_DATA "+JSON.stringify({actual:witness.length,negative:negative.length,wire:wire.length,missing:missing.length}));
