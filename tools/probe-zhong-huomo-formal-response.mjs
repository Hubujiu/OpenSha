// Actual independent Huomo flash and rescue Game trial; borrow deliberately unimplemented.
import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
const witness=[];
import {newMatch,chooseBotAction,submit,trySubmit,perspective,restore,encode,checkState} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {huomoSkill,zuodingSkill,zhongHero} from "../engine/abilities/h4c-zhong-binding.ts";
import {huomoForms,huomoBudget} from "../engine/abilities/h4c-zhong-huomo-model.ts";
const ver=zhongHero.versionKey,mode=pilotIdentity(5,ver),via=huomoSkill.key;
const counts={games:0,steps:0,response:0,evade:0,rescue:0,selfPeach:0,selfWine:0,otherPeach:0,evadeEffects:0,healEffects:0,saved:0,evadeNoImmediateDamage:0,duelBlocked:0,invasionBlocked:0,borrowObserved:0,topExit:0,restores:0,negative:0,closed:0};
const samples={},rows=[],unavailable=[];
const isHuomo=a=>(a.type==="play"||a.type==="respond")&&a.via===via;
for(let seed=1;seed<=64;seed++){
 let m=newMatch(mode,seed),selected=false,steps=0,used=0;
 if(!m.state.draft?.pool.flat().some(h=>h.versionKey===ver)){unavailable.push(seed);continue;}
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
   }else if(hero?.seat===q.actor&&q.kind==="borrow"){
     counts.borrowObserved++;assert.ok(!v.actions.some(isHuomo));a=chooseBotAction(v);
   }else if(hero?.seat===q.actor&&(q.kind==="evade"||q.kind==="rescue")){
     const choices=v.actions.filter(isHuomo);
     if(q.kind==="evade")a=choices.find(x=>x.as==="闪")??chooseBotAction(v);
     else if(q.target===q.actor)a=choices.find(x=>x.as===(!counts.selfWine?"酒":"桃"))??choices[0]??chooseBotAction(v);
     else a=choices.find(x=>x.as==="桃")??chooseBotAction(v);
   }else if(q.kind==="play"&&hero?.life==="alive"&&q.actor!==hero.seat&&(!counts.selfWine||!counts.selfPeach)){
     a=v.actions.find(x=>x.type==="play"&&!x.as&&x.target===hero.seat&&g.scenario.cards[x.card].name.endsWith("杀"))??chooseBotAction(v);
   }else{
     const ordinary=v.actions.filter(x=>!isHuomo(x));a=chooseBotAction({...v,actions:ordinary});
   }
   const h=a.type==="respond"&&a.via===via,before=project(g);
   if(h){
     assert.ok(q.kind==="evade"||q.kind==="rescue");assert.ok(!g.turn.flags.includes(huomoBudget(q.actor,a.as)));
     assert.equal(before.pilot.huomoDemand,q.kind==="evade"?2:4);
     const target=q.kind==="evade"?q.actor:q.target;assert.equal(before.pilot.huomoTarget,target+1);
     if(q.kind==="rescue"&&q.target!==q.actor)assert.equal(a.as,"桃");
     for(const forged of [{...a,at:g.revision+1},{...a,materials:[a.card]},{...a,as:q.kind==="evade"?"杀":"闪"}]){
       const reject=trySubmit(m,forged);assert.equal(reject.accepted,false);assert.equal(encode(reject.match),encode(m));counts.negative++;
     }
   }
   try{m=submit(m,a);checkState(m.state);}catch(e){console.error("HUOMO_RESPONSE_ERROR "+JSON.stringify({seed,revision:g.revision,action:command(a),prompt:q.kind,error:String(e)}));throw e;}
   steps++;
   const next=project(m.state),cmd=command(a);
   if(witness.length===0||before.pilot.huomoActive.length||next.pilot.huomoIssued.length||next.pilot.huomoClosed.length)witness.push({seed,before,action:cmd,next});
   if(h){
     const r=next.pilot.huomoIssued[0];assert.ok(r);assert.equal(r.actor,a.actor);assert.equal(r.name,a.as);assert.equal(r.mode,q.kind);assert.equal(r.target,q.kind==="evade"?q.actor:q.target);
     assert.equal(r.need,q.kind==="evade"?(q.attack.needed??1):0);
     const move=next.transfers.find(x=>x.id===r.cost);assert.ok(move&&move.dst===0&&move.src===r.src&&!move.bottom);
     const events=m.state.events.filter(e=>e.seq>g.sequence);
     const ve=events.find(e=>e.type===(q.kind==="evade"?"virtualRespond":"virtualPlay")&&e.sourceId===via);
     assert.ok(ve);assert.equal("card" in ve,false);assert.equal(ve.target,r.target);assert.equal(ve.name,r.name);
     assert.ok(events.some(e=>e.type==="skill"&&e.origin?.versionKey===ver&&e.origin.skillId===huomoSkill.id&&e.origin.branchId===(a.as==="闪"?"evade":a.as==="酒"?"wine":"peach")));
     assert.ok(!next.receipts.some(x=>x.id===r.cost));receipts.set(r.token,r);top.set(r.cost,r.token);
     counts.response++;used++;counts[q.kind]++;
     if(q.kind==="rescue")counts[q.target===q.actor?(a.as==="酒"?"selfWine":"selfPeach"):"otherPeach"]++;
     if(q.kind==="evade")samples.evade??={seed,receipt:r,payment:move,virtual:ve};
     else samples[q.target===q.actor?(a.as==="酒"?"selfWine":"selfPeach"):"otherPeach"]??={seed,receipt:r,payment:move,virtual:ve};
     const packed=JSON.parse(encode(m));assert.ok(packed.moves.some(r=>r[2]===11));assert.deepEqual(restore(mode,encode(m)).state,m.state);counts.restores++;
   }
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
 counts.games++;counts.steps+=steps;rows.push({seed,steps,used});
 if(counts.evadeEffects&&counts.healEffects&&counts.selfPeach&&counts.selfWine&&counts.otherPeach&&counts.saved&&counts.duelBlocked&&counts.invasionBlocked&&counts.topExit)break;
}
console.log("HUOMO_RESPONSE_REAL "+JSON.stringify({counts,samples,rows,unavailable,missing:["evadeEffects","healEffects","selfPeach","selfWine","otherPeach","saved","duelBlocked","invasionBlocked","topExit","borrowObserved"].filter(k=>!counts[k]),scope:"actual virtual evade and rescue use; pure duel/invasion rejected, borrow still not implemented even if observed; no formal wire or whole hero acceptance",lean:"not-run"}));

const sample=witness.find(x=>x.next.pilot.huomoIssued.length&&x.next.pilot.huomoEffects.length), ordinary=witness[0];
assert.ok(sample&&ordinary&&!ordinary.next.pilot.huomoIssued.length);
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
const fields=["huomoDemand","huomoTarget","huomoNeed","huomoActive","huomoIssued","huomoClosed","huomoHits","huomoEffects","huomoResolved"];
const wire=[ordinary.before,ordinary.next,sample.before,sample.next];
const missing=[];
for(const [i,frame] of wire.entries())for(const field of fields){const bad=structuredClone(frame);delete bad.pilot[field];missing.push({label:i+"/"+field,frame:bad});}
writeFileSync(process.argv[2]??"huomo-response-wire.json",JSON.stringify({cases:witness,negative,wire,missing}));
console.log("HUOMO_WIRE_DATA "+JSON.stringify({actual:witness.length,negative:negative.length,wire:wire.length,missing:missing.length}));
