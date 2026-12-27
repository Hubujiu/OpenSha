// Real isolated active Huomo peach/wine/slash independent-name trial.
import assert from "node:assert/strict";
import {writeFileSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
const replayDir=process.argv[3];if(replayDir)mkdirSync(replayDir,{recursive:true});
const digest=s=>createHash("sha256").update(s).digest("hex");
const witness=[];const nested=[];
import {newMatch,chooseBotAction,submit,trySubmit,perspective,restore,encode,checkState} from "../engine/index.ts";
import {legalActions} from "../engine/rules.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {zhongHero,huomoSkill,zuodingSkill} from "../engine/abilities/h4c-zhong-binding.ts";
import {huomoBudget} from "../engine/abilities/h4c-zhong-huomo-model.ts";
const mode=pilotIdentity(5,zhongHero.versionKey),ver=zhongHero.versionKey,via=huomoSkill.key;
const counts={games:0,steps:0,used:0,peach:0,wine:0,slash:0,healEffects:0,wineEffects:0,healAmount:0,wineBoost:0,allThreeTurn:0,twoNamesTurn:0,repeatPeachReject:0,wineQuota:0,topExit:0,restores:0,negative:0,closed:0,normal:0,fire:0,thunder:0,damage:0,potentialNested:0};
const samples={},rows=[],unavailable=[];
const isHuomo=a=>a.type==="play"&&a.via===via;
const category=name=>name.endsWith("杀")?"杀":name;
for(let seed=1;seed<=96;seed++){
 let m=newMatch(mode,seed),selected=false,steps=0,used=0;
 if(!m.state.draft?.pool.flat().some(h=>h.versionKey===ver)){unavailable.push(seed);continue;}
 const trace={initial:project(m.state),moves:[]};
 const receipts=new Map(),turns=new Map(),wineTurn=new Set(),top=new Map(),checkedPeach=new Set(),checkedWine=new Set(),closed=new Set();
 while(m.state.prompt&&steps<5000){
   const g=m.state,q=g.prompt,v=perspective(g,q.actor),hero=g.players.find(p=>p.general?.versionKey===ver);
   let a;
   const plain={...v,actions:v.actions.filter(a=>!(a.type==="respond"&&a.via===via))};
   if(g.huomoActive&&hero?.seat===q.actor&&(q.kind==="evade"||q.kind==="rescue"||q.kind==="borrow")){
     const copy=structuredClone(g);delete copy.huomoActive;
     const options=legalActions(copy).filter(a=>a.type==="respond"&&a.via===via);
     if(options.length){assert.ok(!v.actions.some(a=>a.type==="respond"&&a.via===via));counts.potentialNested++;nested.push({seed,revision:g.revision,prompt:q.kind,previous:g.huomoActive,otherwiseLegal:options.map(a=>({as:a.as,card:a.card}))});}
   }
   const i=v.candidates.findIndex(h=>h.versionKey===ver);
   if(g.draft&&i>=0){a=v.actions[i];assert.deepEqual(v.candidates[i].skills,[huomoSkill.key,zuodingSkill.key]);selected=true;}
   else if(q.kind==="play"&&hero?.seat===q.actor){
     const hs=v.actions.filter(isHuomo);
     const peach=hs.find(x=>x.as==="桃"),wine=hs.find(x=>x.as==="酒");
     const preferred=!counts.normal?"杀":!counts.fire?"火杀":!counts.thunder?"雷杀":"杀";
     const slash=hs.find(x=>x.as===preferred)??hs.find(x=>x.as?.endsWith("杀"));
     if(g.turn.flags.includes(huomoBudget(q.actor,"桃"))&&!checkedPeach.has(g.turn.number)&&hero.hp<hero.maxHp){
       const copy=structuredClone(g);copy.turn.flags=copy.turn.flags.filter(f=>f!==huomoBudget(q.actor,"桃"));
       const repeat=legalActions(copy).find(x=>isHuomo(x)&&x.as==="桃");
       if(repeat){assert.ok(!hs.some(x=>x.as==="桃"));const bad=trySubmit(m,repeat);assert.equal(bad.accepted,false);assert.equal(encode(bad.match),encode(m));counts.repeatPeachReject++;counts.negative++;checkedPeach.add(g.turn.number);samples.repeatPeach??={seed,turn:g.turn.number,actor:q.actor};}
     }
     if(g.turn.flags.includes(huomoBudget(q.actor,"酒"))&&g.turn.drank&&!checkedWine.has(g.turn.number)){
       assert.ok(!hs.some(x=>x.as==="酒"));checkedWine.add(g.turn.number);counts.wineQuota++;
     }
     a=peach??wine??slash??chooseBotAction(plain);
   }else if(q.kind==="play"&&hero?.life==="alive"&&q.actor!==hero.seat&&!counts.healEffects){
     a=v.actions.find(x=>x.type==="play"&&x.target===hero.seat&&!x.as&&g.scenario.cards[x.card].name.endsWith("杀"))??chooseBotAction(plain);
   }else if(q.kind==="evade"&&(q.attack.virtual||q.actor===hero?.seat&&!counts.healEffects))a=v.actions.find(x=>x.type==="pass")??chooseBotAction(plain);
   else a=chooseBotAction(plain);
   const h=isHuomo(a),before=project(g);
   if(h){
     assert.ok(!g.turn.flags.includes(huomoBudget(a.actor,a.as)));
     if(a.as==="桃"||a.as==="酒")assert.equal(a.target,null);
     const bad=trySubmit(m,{...a,at:g.revision+1});assert.equal(bad.accepted,false);assert.equal(encode(bad.match),encode(m));counts.negative++;
   }
   try{m=submit(m,a);checkState(m.state);}catch(e){console.error("HUOMO_ACTIVE_BASIC_ERROR "+JSON.stringify({seed,revision:g.revision,action:command(a),prompt:q.kind,error:String(e)}));throw e;}
   steps++;
   const next=project(m.state),c=command(a);
   if(replayDir)trace.moves.push({action:c,next});
   if(witness.length===0||before.pilot.huomoActive.length||next.pilot.huomoIssued.length||next.pilot.huomoClosed.length)witness.push({seed,before,action:c,next});
   if(h){
     const r=next.pilot.huomoIssued[0];assert.ok(r);assert.equal(r.name,a.as);assert.equal(r.target,a.target??a.actor);
     receipts.set(r.token,r);top.set(r.cost,r.token);counts.used++;used++;
     const old=turns.get(r.turn)??new Set(),cat=category(r.name);
     assert.ok(!old.has(cat));old.add(cat);turns.set(r.turn,old);
     if(old.size===2){counts.twoNamesTurn++;samples.twoNames??={seed,turn:r.turn,actor:r.actor,names:[...old]};}
     if(old.size===3){counts.allThreeTurn++;samples.allThree??={seed,turn:r.turn,actor:r.actor,names:[...old]};}
     counts[cat==="桃"?"peach":cat==="酒"?"wine":"slash"]++;
     if(cat==="杀")counts[r.name==="杀"?"normal":r.name==="火杀"?"fire":"thunder"]++;
     if(cat==="杀"&&wineTurn.has(r.turn)&&g.turn.wine){
       assert.ok(m.state.bonuses>0);counts.wineBoost++;samples.wineBoost??={seed,turn:r.turn,slash:r,bonus:m.state.bonuses};
     }
     const move=next.transfers.find(x=>x.id===r.cost);
     assert.ok(move&&move.dst===0&&move.src===r.src&&!move.bottom);
     const events=m.state.events.filter(e=>e.seq>g.sequence);
     const ve=events.find(e=>e.type==="virtualPlay"&&e.sourceId===via);
     assert.ok(ve);assert.equal("card" in ve,false);assert.equal(ve.name,r.name);assert.equal(ve.actor,r.actor);assert.equal(ve.target,r.target);
     assert.ok(events.some(e=>e.type==="skill"&&e.origin?.versionKey===ver&&e.origin.skillId===huomoSkill.id&&e.origin.branchId===(cat==="桃"?"peach":cat==="酒"?"wine":r.name==="火杀"?"fire":r.name==="雷杀"?"thunder":"slash")));
     assert.ok(!next.receipts.some(x=>x.id===r.cost));
     assert.deepEqual(restore(mode,encode(m)).state,m.state);counts.restores++;
     samples[cat]??={seed,receipt:r,payment:move,virtual:ve};
   }
   for(const hit of next.pilot.huomoHits){const r=receipts.get(hit.token);assert.ok(r&&r.name.endsWith("杀"));assert.equal(hit.source,r.actor);const delta=next.people[hit.target].changes[hit.index];assert.equal(delta.kind,0);assert.equal(delta.amount,hit.amount);counts.damage++;samples.damage??={seed,receipt:r,hit};}
   for(const e of next.pilot.huomoEffects){
     const r=receipts.get(e.token);assert.ok(r);assert.equal(e.target,r.actor);assert.equal(e.actor,r.actor);
     if(e.kind==="heal"){
       assert.equal(r.name,"桃");if(e.amount){const d=next.people[e.target].changes[e.index];assert.equal(d.kind,2);assert.equal(d.amount,e.amount);counts.healEffects++;counts.healAmount+=e.amount;samples.heal??={seed,receipt:r,effect:e};}
     }else{
       assert.equal(r.name,"酒");assert.equal(next.modes[e.index],5);assert.equal(e.amount,1);wineTurn.add(r.turn);counts.wineEffects++;samples.wineEffect??={seed,receipt:r,effect:e,modes:next.modes};
     }
     for(const mutate of [b=>b.pilot.huomoEffects[0].target=(e.target+1)%b.people.length,b=>b.pilot.huomoEffects[0].amount=e.amount+1,b=>b.pilot.huomoEffects[0].index=e.index+100]){
       const bad=structuredClone(next);mutate(bad);assert.throws(()=>certify(before,bad,c));counts.negative++;
     }
   }
   for(const id of next.pilot.huomoClosed){assert.ok(receipts.has(id));assert.ok(!closed.has(id));closed.add(id);counts.closed++;}
   for(const x of next.transfers)if(x.src===0&&top.has(x.id)){
     const token=top.get(x.id);top.delete(x.id);counts.topExit++;samples.topExit??={seed,token,move:x};
   }
 }
 assert.ok(selected&&m.state.result!==null);assert.equal(closed.size,receipts.size);assert.deepEqual(restore(mode,encode(m)).state,m.state);
 if(replayDir){assert.equal(trace.moves.length,steps);const bytes=JSON.stringify(trace)+"\n";const path=replayDir+"/active-"+seed+".ndjson";writeFileSync(path,bytes);console.log("HUOMO_FULL_TRACE "+JSON.stringify({seed,path,steps,used,raw:digest(bytes),save:digest(encode(m))}));}
 counts.games++;counts.steps+=steps;rows.push({seed,steps,used});
 if(counts.peach&&counts.wine&&counts.slash&&counts.healEffects&&counts.wineEffects&&counts.wineBoost&&counts.allThreeTurn&&counts.repeatPeachReject&&counts.wineQuota&&counts.topExit&&counts.normal&&counts.fire&&counts.thunder&&counts.damage)break;
}
console.log("HUOMO_ACTIVE_FORMAL_REAL "+JSON.stringify({counts,samples,rows,unavailable,missing:["normal","fire","thunder","damage","peach","wine","slash","healEffects","wineEffects","wineBoost","allThreeTurn","repeatPeachReject","wineQuota","topExit"].filter(k=>!counts[k]),scope:"actual active Huomo only; counterfactual nested discovery never submitted; no whole hero acceptance",nested,lean:"not-run"}));

const negative=[];
const slash=witness.find(x=>x.next.pilot.huomoIssued.some(h=>h.name.endsWith("杀")));
const hit=witness.find(x=>x.next.pilot.huomoHits.length);
const wine=witness.find(x=>x.next.pilot.huomoEffects.some(e=>e.kind==="wine"));
const peach=witness.find(x=>x.next.pilot.huomoEffects.some(e=>e.kind==="heal"));
assert.ok(slash&&hit&&wine&&peach);
for(const [label,pair,change] of [
 ["physical-receipt",slash,x=>x.next.receipts.push({id:x.action.costs[0],kind:4})],
 ["physical-price-route",slash,x=>x.next.transfers.find(m=>m.id===x.action.costs[0]).dst=2],
 ["wrong-hit-source",hit,x=>x.next.pilot.huomoHits[0].source=(x.next.pilot.huomoHits[0].source+1)%x.next.people.length],
 ["wrong-hit-amount",hit,x=>x.next.pilot.huomoHits[0].amount++],
 ["wrong-hit-index",hit,x=>x.next.pilot.huomoHits[0].index+=100],
 ["wrong-wine-effect",wine,x=>x.next.pilot.huomoEffects[0].kind="heal"],
 ["wrong-peach-effect",peach,x=>x.next.pilot.huomoEffects[0].amount++]
]){const a=structuredClone(pair);change(a);assert.throws(()=>certify(a.before,a.next,a.action));negative.push({label,pair:a});}
const wire=[witness[0].before,slash.before,slash.next,hit.next,wine.next,peach.next];
const fields=["huomoDemand","huomoTarget","huomoNeed","huomoActive","huomoIssued","huomoClosed","huomoHits","huomoEffects","huomoResolved"];
const missing=[];for(const [i,frame] of wire.entries())for(const field of fields){const bad=structuredClone(frame);delete bad.pilot[field];missing.push({label:i+"/"+field,frame:bad});}
writeFileSync(process.argv[2]??"huomo-active-wire.json",JSON.stringify({cases:witness,negative,wire,missing}));
console.log("HUOMO_ACTIVE_WIRE_DATA "+JSON.stringify({actual:witness.length,negative:negative.length,wire:wire.length,missing:missing.length,nested:counts.potentialNested}));
