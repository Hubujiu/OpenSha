// Independent actual Zuoding transition ledger and real private menu witnesses.
import assert from "node:assert/strict";
import {writeFileSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
const replayDir=process.argv[3];if(replayDir)mkdirSync(replayDir,{recursive:true});
const digest=s=>createHash("sha256").update(s).digest("hex");
import {newMatch,chooseBotAction,submit,trySubmit,perspective,restore,encode,checkState} from "../engine/index.ts";
import {project,command,certify,checkOpening} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {zuodingLedger,zuodingHold} from "../engine/abilities/h4c-zhong-zuoding-check.ts";
import {zuodingSkill,huomoSkill} from "../engine/abilities/h4c-zhong-binding.ts";
const ver="msgs-2593-classic",mode=pilotIdentity(5,ver),prefix=zuodingSkill.key+"/seen/";
const counts={games:0,steps:0,queued:0,checked:0,offered:0,blocked:0,accepted:0,declined:0,draw1:0,draw0:0,restores:0,hostReject:0,damage:0,crossPhaseDamage:0,playDamage:0,otherDamage:0,multiTarget:0,bothSafe:0,ownerSafeTargetHurt:0,ownerHurtTargetSafe:0,bothHurt:0,distinctBothHurt:0,checkedBeforeDamage:0,checkedBeforeHealth:0,playEntryDamage:0,delayedCheck:0};
const cases=[],negative=[],seen=new Set(),samples={},rows=[],unavailable=[];
const reject=(label,pair,mutate)=>{if(seen.has(label))return;const bad=structuredClone(pair);mutate(bad);assert.equal(zuodingLedger(bad.before,bad.entry.next,bad.entry.action),false,label);assert.throws(()=>certify(bad.before,bad.entry.next,bad.entry.action));seen.add(label);negative.push({label,pair:bad,hold:null});};
for(const seed of [1,2,6,8,...Array.from({length:28},(_,i)=>i+9)]){
 let m=newMatch(mode,seed),selected=false,steps=0,used=0;
 if(!m.state.draft.pool.flat().some(h=>h.versionKey===ver)){unavailable.push(seed);continue;}
 const opening=project(m.state);checkOpening(opening);
 for(const flag of [prefix+"999","huomo/0/杀"]){const bad=structuredClone(opening);bad.flags.push(flag);assert.throws(()=>checkOpening(bad));}
 assert.ok(!opening.pilot.zhongSources.length&&!opening.pilot.zhongOffer.length&&!opening.pilot.zhongDamage.length&&!opening.pilot.zhongHurt.length);
 while(m.state.prompt&&steps<5000){
  const g=m.state,q=g.prompt,v=perspective(g,q.actor),hero=g.players.find(p=>p.general?.versionKey===ver);
  const plain={...v,actions:v.actions.filter(a=>a.via!==huomoSkill.key)},idx=v.candidates.findIndex(h=>h.versionKey===ver);
  let a,chosen;
  if(g.draft&&idx>=0){a=v.actions[idx];selected=true;assert.deepEqual(v.candidates[idx].skills,[huomoSkill.key,zuodingSkill.key]);}
  else if(q.kind==="pick"&&q.title==="佐定 · 选择摸牌者"){
   const opts=q.options.map(o=>o.steps[0]),offer=opts[0].offer;
   assert.deepEqual(offer,g.zhongOffer);assert.deepEqual(opts.slice(0,-1).map(x=>x.target),offer.eligible);assert.equal(opts.at(-1).target,null);
   assert.ok(opts.every(x=>x.kind==="zhong"&&x.stage==="choose"&&JSON.stringify(x.offer)===JSON.stringify(offer)));
   const other=perspective(g,(q.actor+1)%g.players.length);assert.equal(other.prompt.title,"选择中");assert.equal(other.prompt.options.length,0);assert.equal(other.actions.length,0);
   assert.deepEqual(restore(mode,encode(m)).state,g);counts.restores++;
   a=v.actions[seed%3===0?opts.length-1:Math.max(0,offer.eligible.findIndex(i=>(g.zhongHurt??[]).includes(i)))];chosen=opts[a.index].target;
   for(const bad of [{...a,at:g.revision+1},{...a,index:9999}]){const rejected=trySubmit(m,bad);assert.equal(rejected.accepted,false);assert.equal(encode(rejected.match),encode(m));counts.hostReject++;}
  }else if(q.kind==="play"&&hero?.life==="alive"&&q.actor!==hero.seat){
   const attack=v.actions.find(a=>a.type==="play"&&a.target===hero.seat&&!a.as&&g.scenario.cards[a.card].name.endsWith("杀"));
   const spade=v.actions.find(a=>a.type==="play"&&!a.as&&!a.materials&&g.scenario.cards[a.card].suit==="♠"&&a.target!=null);
   const other=seed>=7&&(g.zhongHurt??[]).includes(hero.seat)&&!counts.distinctBothHurt?v.actions.find(a=>a.type==="play"&&!a.as&&a.target!=null&&a.target!==hero.seat&&!(g.zhongHurt??[]).includes(a.target)&&["杀","火杀","雷杀","决斗","火攻","南蛮入侵","万箭齐发"].includes(g.scenario.cards[a.card].name)):undefined;
   a=(!(g.zhongHurt??[]).includes(hero.seat)?attack:undefined)??other??spade??chooseBotAction(plain);
  }else a=chooseBotAction(plain);
  const before=project(g),action=command(a);
  try{m=submit(m,a);checkState(m.state);}catch(e){console.error("ZUODING_GATE_RUNTIME "+JSON.stringify({seed,revision:g.revision,prompt:q.kind,action,error:String(e)}));throw e;}
  steps++;const next=project(m.state),p={seed,before,entry:{action,next}};
  assert.equal(zuodingHold(before,next,action),0,"actual supported trial hit a previously unproved interaction");
  if(!zuodingLedger(before,next,action)){console.error("ZUODING_GATE_REJECT_REAL "+JSON.stringify({seed,revision:g.revision,prompt:q.kind,action,prev:before.pilot,next:next.pilot,oldPhase:before.phase,newPhase:next.phase,oldTurn:before.turn,newTurn:next.turn,ticks:next.ticks,changes:next.people.map(x=>x.changes),moves:next.transfers}));throw Error("actual ledger rejected");}
  const z=next.pilot;cases.push(p);
  if(z.zhongDamage.length){
    counts.damage+=z.zhongDamage.length;counts.playDamage+=z.zhongDamage.filter(x=>x.phase===3).length;counts.otherDamage+=z.zhongDamage.filter(x=>x.phase!==3).length;
    if(next.phase===3&&(before.phase!==3||before.turn!==next.turn))counts.playEntryDamage++;
    if(before.phase!==next.phase||before.turn!==next.turn){counts.crossPhaseDamage++;samples.crossPhase??={seed,revision:g.revision,oldPhase:before.phase,newPhase:next.phase,oldTurn:before.turn,newTurn:next.turn,damage:z.zhongDamage,ticks:next.ticks};}
    reject("missing-damage",p,b=>b.entry.next.pilot.zhongDamage.pop());
    reject("forged-damage-amount",p,b=>b.entry.next.pilot.zhongDamage[0].amount++);
    reject("forged-damage-tick",p,b=>b.entry.next.pilot.zhongDamage[0].at=b.entry.next.ticks.length+1);
  }
  if(next.phase===3&&z.zhongHurt.length)reject("forged-hurt",p,b=>b.entry.next.pilot.zhongHurt=[]);
  if(z.zhongQueued.length){
   counts.queued++;
   if(z.zhongChecked.length&&z.zhongOffer.length)reject("omit-entire-opportunity",p,b=>{b.entry.next.pilot.zhongQueued=[];b.entry.next.pilot.zhongConsumed=[];b.entry.next.pilot.zhongChecked=[];b.entry.next.pilot.zhongOffer=[];b.entry.next.pilot.zhongSources=[];});
   reject("wrong-source-card",p,b=>b.entry.next.pilot.zhongQueued[0].card=(b.entry.next.pilot.zhongQueued[0].card+1)%162);
   reject("wrong-source-token",p,b=>b.entry.next.pilot.zhongQueued[0].token++);
   reject("wrong-source-owner",p,b=>b.entry.next.pilot.zhongQueued[0].owner=b.entry.next.pilot.zhongQueued[0].source);
   reject("missing-source",p,b=>b.entry.next.pilot.zhongQueued=[]);
  }
  for(const w of z.zhongChecked){
   counts.checked++;if(w.damageCount)counts.checkedBeforeDamage++;if(w.vitals.some(n=>n>0))counts.checkedBeforeHealth++;if(w.token!==action.stamp)counts.delayedCheck++;
   if(w.offered)counts.offered++;else counts.blocked++;
   if(w.targets.length>1){counts.multiTarget++;reject("multi-target-omission",p,b=>b.entry.next.pilot.zhongChecked[0].targets.pop());}
   for(const target of w.alive){
    const own=w.hurt.includes(w.owner),hit=w.hurt.includes(target);
    const key=own?(hit?"bothHurt":"ownerHurtTargetSafe"):(hit?"ownerSafeTargetHurt":"bothSafe");
    counts[key]++;if(own&&hit&&target!==w.owner){counts.distinctBothHurt++;samples.distinctBothHurt??={seed,sourceSeq:w.sourceSeq,owner:w.owner,target,hurt:w.hurt,eligible:w.eligible};}
   }
   reject("checked-hurt",p,b=>{const w=b.entry.next.pilot.zhongChecked[0];w.hurt=w.hurt.includes(w.owner)?w.hurt.filter(i=>i!==w.owner):[...w.hurt,w.owner];});
   reject("checked-vitals",p,b=>b.entry.next.pilot.zhongChecked[0].vitals[0]=99);
   reject("checked-eligible",p,b=>{const w=b.entry.next.pilot.zhongChecked[0];w.eligible=w.eligible.length?[]:[w.owner];});
   if(w.offered)reject("missing-choice",p,b=>b.entry.next.pilot.zhongOffer=[]);
  }
  for(const j of z.zhongJournal){
   assert.equal(j.target,chosen);used++;
   if(chosen===null){counts.declined++;assert.equal(j.draw,0);}
   else{counts.accepted++;if(j.draw)counts.draw1++;else counts.draw0++;assert.ok(m.state.events.some(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.skillId===zuodingSkill.id&&e.origin?.branchId==="draw"));}
   reject("wrong-draw-target",p,b=>b.entry.next.pilot.zhongJournal[0].target=(j.owner+1)%b.entry.next.people.length===j.target?j.owner:(j.owner+1)%b.entry.next.people.length);
   reject("wrong-draw-amount",p,b=>b.entry.next.pilot.zhongJournal[0].draw++);
   if(before.turn===next.turn)reject("missing-source-marker",p,b=>b.entry.next.flags=b.entry.next.flags.filter(f=>f!==prefix+j.sourceSeq));
   reject("wrong-journal-token",p,b=>b.entry.next.pilot.zhongJournal[0].token++);
  }
  if(!z.zhongJournal.length&&before.turn===next.turn)reject("forged-marker",p,b=>b.entry.next.flags.push(prefix+"999999"));
 }
 assert.ok(selected&&m.state.result!==null);assert.deepEqual(restore(mode,encode(m)).state,m.state);
 if(replayDir){const moves=cases.filter(p=>p.seed===seed).map(p=>p.entry);assert.equal(moves.length,steps);const bytes=JSON.stringify({initial:opening,moves})+"\n";const path=replayDir+"/zuoding-"+seed+".ndjson";writeFileSync(path,bytes);console.log("ZUODING_FULL_TRACE "+JSON.stringify({seed,path,steps,used,raw:digest(bytes),save:digest(encode(m))}));}
 counts.games++;counts.steps+=steps;rows.push({seed,steps,used});
 console.log("ZUODING_LEDGER_GAME "+JSON.stringify({seed,steps,used,counts}));
 if(seed>=8&&counts.accepted&&counts.declined&&counts.blocked&&counts.damage&&counts.crossPhaseDamage&&counts.multiTarget&&counts.distinctBothHurt)break;
}
const realCross=cases.find(x=>x.before.phase!==x.entry.next.phase&&x.entry.next.pilot.zhongDamage.length);
const realCheck=cases.find(x=>x.entry.next.pilot.zhongChecked.length);
const realHealth=cases.find(x=>x.entry.next.pilot.zhongChecked.length&&x.entry.next.pilot.zhongDamage.length);
const realQueue=cases.find(x=>x.entry.next.pilot.zhongQueued.length);
assert.ok(realCross&&realCheck&&realQueue);
console.log("ZUODING_HOLD_DIAGNOSTIC "+JSON.stringify({realCheckedWithLaterDamage:!!realHealth,precheckHealthNegative:"controlled field mutation, not witnessed legal sequence"}));
const scopeNeg=(label,pair,hold,mutate)=>{
 const bad=structuredClone(pair);mutate(bad);assert.equal(zuodingHold(bad.before,bad.entry.next,bad.entry.action),hold,label);
 assert.equal(zuodingLedger(bad.before,bad.entry.next,bad.entry.action),false,label);
 assert.throws(()=>certify(bad.before,bad.entry.next,bad.entry.action),new RegExp("Zuoding interaction hold "+hold));
 seen.add(label);negative.push({label,pair:bad,hold});
};
scopeNeg("hold-play-entry-damage",realCross,1,p=>{p.entry.next.phase=3;p.entry.next.ticks.push({kind:2,value:3});if(p.before.people.find(x=>x.general===ver)?.life===2){for(const f of [p.before,p.entry.next]){const z=f.people.find(x=>x.general===ver);z.life=0;z.hp=1;}}});
scopeNeg("hold-delayed-check",realCheck,2,p=>{p.entry.next.pilot.zhongChecked[0].token++;});
scopeNeg("hold-precheck-health",realHealth??realCheck,3,p=>{const w=p.entry.next.pilot.zhongChecked[0],d=p.entry.next.pilot.zhongDamage[0];if(d){w.damageCount=1;w.vitals[d.target]=d.index+1;}else w.vitals[0]=1;});
scopeNeg("hold-noncanonical-source",realQueue,4,p=>{p.entry.action.kind=0;});
scopeNeg("hold-retired-unchecked",realCheck,5,p=>{p.entry.next.pilot.zhongChecked=[];});
const wire=[cases[0].before,
 cases.find(x=>x.entry.next.pilot.zhongDamage.length)?.entry.next,
 cases.find(x=>x.entry.next.pilot.zhongChecked.some(w=>w.offered))?.entry.next,
 cases.find(x=>x.entry.next.pilot.zhongChecked.some(w=>!w.offered))?.entry.next,
 cases.find(x=>x.entry.next.pilot.zhongJournal.some(j=>j.target!==null))?.entry.next,
 cases.find(x=>x.entry.next.pilot.zhongJournal.some(j=>j.target===null))?.entry.next];
assert.ok(wire.every(x=>x));
const fields=["zhongHurt","zhongDamage","zhongSources","zhongQueued","zhongConsumed","zhongOffer","zhongChecked","zhongJournal"],missing=[];
for(const [i,frame] of wire.entries())for(const field of fields){const bad=structuredClone(frame);assert.ok(Object.hasOwn(bad.pilot,field));delete bad.pilot[field];missing.push({label:i+"/"+field,frame:bad});}
writeFileSync(process.argv[2]??"zuoding-ledger.json",JSON.stringify({cases,negative,wire,missing}));
console.log("ZUODING_WIRE_DATA "+JSON.stringify({actual:cases.length,negative:negative.length,wire:wire.length,missing:missing.length}));

console.log("ZUODING_LEDGER_ACTUAL "+JSON.stringify({counts,rows,samples,unavailable,negative:[...seen],scopeHoldNegatives:negative.filter(n=>n.hold!==null).map(n=>({label:n.label,hold:n.hold})),actualPairs:cases.length,missing:["accepted","declined","blocked","crossPhaseDamage","distinctBothHurt","draw0"].filter(k=>!counts[k]),lean:"not-run",scope:"actual TS narrow source/phase/damage/choice observer gate; not formal registration"}));

assert.ok(counts.accepted&&counts.declined&&counts.blocked&&counts.damage&&counts.crossPhaseDamage&&counts.multiTarget&&counts.distinctBothHurt,"required true coverage missing; see exact report above");
