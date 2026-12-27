// Exact original real seed1 source and two actual choices. No constructed
// game state, no inject/restore modified state. Negatives mutate proof pairs only.
import assert from "node:assert/strict";
import {writeFileSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {newMatch,chooseBotAction,submit,trySubmit,perspective,restore,encode,checkState} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {printed} from "../engine/abilities/filters.ts";
import {zuodingLedger,zuodingHold} from "../engine/abilities/h4c-zhong-zuoding-check.ts";
import {huomoSkill,zuodingSkill,zhongHero} from "../engine/abilities/h4c-zhong-binding.ts";
const ver=zhongHero.versionKey,mode=pilotIdentity(5,ver),cases=[],negative=[],rows=[],samples={};
const replayDir=process.argv[3];if(replayDir)mkdirSync(replayDir,{recursive:true});
const digest=s=>createHash("sha256").update(s).digest("hex");
let sourceSample,clubSample,choiceSample,printedSample,equipSample,equipChoice;
for(const branch of ["decline","accept"]){
 let m=newMatch(mode,1),steps=0,zSeen=false,clubSeen=false,plainSeen=false,selected=false,realSource,realChoice;
 const trace={initial:project(m.state),moves:[]};
 while(m.state.prompt&&steps<5000){
  const g=m.state,q=g.prompt,v=perspective(g,q.actor),hero=g.players.find(p=>p.general?.versionKey===ver),p=g.players[q.actor];
  const plain={...v,actions:v.actions.filter(a=>a.via!==huomoSkill.key)},idx=v.candidates.findIndex(h=>h.versionKey===ver);
  let a,kind="";
  if(g.draft&&idx>=0){a=v.actions[idx];selected=true;}
  else if(g.draft){
   const already=g.players.map(p=>p.general?.name);
   const preferred=["甘宁","小乔","赵云"].map(name=>v.candidates.findIndex(h=>h.name===name&&!already.includes(name))).find(i=>i>=0);
   a=preferred!==undefined?v.actions[preferred]:chooseBotAction(plain);
  }else if(q.kind==="pick"&&q.title==="佐定 · 选择摸牌者"&&g.zhongOffer?.form==="qixi"&&!realChoice){
   const offer=g.zhongOffer;assert.equal(offer.token,16);assert.equal(offer.card,2);assert.equal(offer.face,"过河拆桥");assert.equal(offer.suit,0);
   assert.deepEqual(q.options.slice(0,-1).map(o=>o.steps[0].target),offer.eligible);
   const other=perspective(g,(q.actor+1)%g.players.length);assert.equal(other.prompt.options.length,0);assert.equal(other.actions.length,0);
   assert.deepEqual(restore(mode,encode(m)).state,g);
   a=v.actions[branch==="accept"?0:v.actions.length-1];kind="qixi-choice";
   for(const bad of [{...a,at:g.revision+1},{...a,index:9999}]){const result=trySubmit(m,bad);assert.equal(result.accepted,false);assert.equal(encode(result.match),encode(m));}
  }else if(branch==="decline"&&q.kind==="pick"&&q.title==="佐定 · 选择摸牌者"&&g.zhongOffer?.token===64){
   const offer=g.zhongOffer;assert.equal(offer.card,140);assert.equal(offer.form,"qixi");assert.equal(offer.face,"过河拆桥");assert.equal(offer.suit,0);assert.deepEqual(offer.eligible,[2]);assert.deepEqual(restore(mode,encode(m)).state,g);
   const other=perspective(g,(q.actor+1)%g.players.length);assert.equal(other.prompt.options.length,0);assert.equal(other.actions.length,0);
   a=v.actions[0];kind="equipped-choice";
   for(const bad of [{...a,at:g.revision+1},{...a,index:9999}]){const result=trySubmit(m,bad);assert.equal(result.accepted,false);assert.equal(encode(result.match),encode(m));}
  }else if(q.kind==="play"&&hero?.life==="alive"&&hero.seat!==q.actor){
   const eligible=a=>a.type==="play"&&a.target!=null&&!a.extra?.length&&!a.via&&!a.materials?.length&&g.players[a.target]?.life==="alive"&&(!(g.zhongHurt??[]).includes(hero.seat)||!(g.zhongHurt??[]).includes(a.target));
   const spade=v.actions.find(a=>eligible(a)&&p.general?.name==="甘宁"&&a.as==="过河拆桥"&&g.scenario.cards[a.card].name!==a.as&&p.hand.includes(a.card)&&printed(g,p,a.card).suit==="♠");
   const club=v.actions.find(a=>eligible(a)&&p.general?.name==="甘宁"&&a.as==="过河拆桥"&&g.scenario.cards[a.card].name!==a.as&&p.hand.includes(a.card)&&printed(g,p,a.card).suit==="♣");
   const ordinary=v.actions.find(a=>eligible(a)&&!a.as&&g.scenario.cards[a.card].suit==="♠"&&printed(g,p,a.card).suit==="♠");
   if(branch==="decline"&&g.revision===64){
    a=v.actions.find(a=>eligible(a)&&a.card===140&&a.as==="过河拆桥"&&a.target===2);assert.ok(a);assert.equal(p.equipment.weapon,140);assert.ok(!p.hand.includes(140)&&!p.storage.includes(140));assert.equal(printed(g,p,140).suit,"♠");kind="equipped-qixi";
   }else if(!zSeen&&spade){a=spade;kind="qixi-spade";}
   else if(!clubSeen&&club){a=club;kind="qixi-club";}
   else if(!plainSeen&&ordinary){a=ordinary;kind="ordinary-spade";}
   else a=chooseBotAction(plain);
  }else a=chooseBotAction(plain);
  const before=project(g),action=command(a);
  try{m=submit(m,a);checkState(m.state);}catch(e){console.error("QIXI_REAL_ERROR "+JSON.stringify({branch,rev:g.revision,prompt:q.kind,action,error:String(e),actor:p.general?.versionKey??p.general?.name,raw:a.type==="play"?g.scenario.cards[a.card]:null,effective:a.type==="play"?printed(g,p,a.card).suit:null,inHand:a.type==="play"&&p.hand.includes(a.card),inStorage:a.type==="play"&&p.storage.includes(a.card),gear:p.equipment,zhong:{seat:hero?.seat,life:hero?.life,hurt:g.zhongHurt},phase:g.turn.phase,turn:g.turn.number}));throw e;}
  steps++;const next=project(m.state),pair={branch,before,entry:{action,next}};trace.moves.push({action,next});cases.push(pair);
  assert.ok(zuodingLedger(before,next,action));
  if(kind==="qixi-spade"){
   assert.equal(g.revision,16);assert.equal(a.card,2);assert.equal(a.as,"过河拆桥");assert.equal(p.general.name,"甘宁");
   const source=next.pilot.zhongQueued[0],checked=next.pilot.zhongChecked[0];assert.ok(source&&checked&&checked.offered);assert.equal(source.form,"qixi");assert.equal(source.suit,0);assert.equal(source.face,"过河拆桥");assert.deepEqual(source.targets,[0]);
   assert.ok(next.transfers.some(m=>m.id===2&&m.src===7&&m.dst===2&&!m.bottom));
   const e=m.state.events.find(e=>e.seq>g.sequence&&e.type==="play"&&e.actor===1&&e.card===2&&e.as==="过河拆桥");assert.ok(e);assert.equal(checked.sourceSeq,e.seq);
   zSeen=true;realSource=pair;sourceSample??=pair;samples[branch+"Source"]={command:action,source,checked,event:e};console.log("QIXI_PREFIX_SOURCE "+JSON.stringify(samples[branch+"Source"]));
  }else if(kind==="qixi-choice"){
   const j=next.pilot.zhongJournal[0];assert.ok(j&&j.form==="qixi"&&j.card===2&&j.token===16);
   assert.equal(j.target,branch==="accept"?0:null);assert.equal(j.draw,branch==="accept"?1:0);
   if(branch==="accept")assert.ok(next.transfers.slice(j.start,j.end).some(m=>m.src===0&&m.dst===3));
   else assert.equal(j.start,j.end);
   realChoice=pair;choiceSample??=pair;samples[branch+"Choice"]=j;console.log("QIXI_PREFIX_CHOICE "+JSON.stringify({branch,j}));
  }else if(kind==="equipped-qixi"){
   const source=next.pilot.zhongQueued[0],checked=next.pilot.zhongChecked[0];assert.ok(source&&checked&&checked.offered);assert.equal(source.form,"qixi");assert.equal(source.suit,0);assert.equal(source.card,140);assert.equal(source.face,"过河拆桥");assert.equal(source.source,1);assert.equal(source.token,64);assert.deepEqual(source.targets,[2]);assert.ok(next.transfers.some(m=>m.id===140&&m.src===8&&m.dst===2&&!m.bottom));assert.equal(m.state.players[1].equipment.weapon,undefined);
   const event=m.state.events.find(e=>e.seq>g.sequence&&e.type==="play"&&e.actor===1&&e.card===140&&e.as==="过河拆桥");assert.ok(event);assert.equal(checked.sourceSeq,event.seq);assert.deepEqual(restore(mode,encode(m)).state,m.state);
   equipSample=pair;samples.equipped={source,checked,event};console.log("QIXI_EQUIPPED_SOURCE "+JSON.stringify(samples.equipped));
  }else if(kind==="equipped-choice"){
   const j=next.pilot.zhongJournal[0];assert.ok(j&&j.form==="qixi"&&j.card===140&&j.token===64);assert.equal(j.target,2);assert.equal(j.draw,1);assert.ok(next.transfers.slice(j.start,j.end).some(m=>m.src===0&&m.dst===11));
   equipChoice=pair;samples.equippedChoice=j;console.log("QIXI_EQUIPPED_CHOICE "+JSON.stringify(j));
  }else if(kind==="qixi-club"){
   assert.equal(printed(g,p,a.card).suit,"♣");assert.ok(!next.pilot.zhongQueued.some(z=>z.token===a.at));clubSeen=true;clubSample??=pair;samples[branch+"Club"]={stamp:a.at,card:a.card,face:a.as};console.log("QIXI_PREFIX_CLUB "+JSON.stringify(samples[branch+"Club"]));
  }else if(kind==="ordinary-spade"){
   const z=next.pilot.zhongQueued.find(z=>z.token===a.at);assert.ok(z&&z.form==="printed"&&z.suit===0);plainSeen=true;printedSample??=pair;samples[branch+"Printed"]=z;console.log("QIXI_PREFIX_PRINTED "+JSON.stringify(z));
  }
 }
 assert.ok(selected&&realSource&&realChoice&&m.state.result!==null);assert.deepEqual(restore(mode,encode(m)).state,m.state);
 if(replayDir){const bytes=JSON.stringify(trace)+"\n",path=replayDir+"/qixi-"+branch+".ndjson";writeFileSync(path,bytes);console.log("QIXI_FULL_TRACE "+JSON.stringify({branch,seed:1,steps,raw:digest(bytes),save:digest(encode(m))}));}
 rows.push({branch,steps,clubSeen,plainSeen});
}
assert.ok(sourceSample&&clubSample&&choiceSample&&printedSample&&equipSample&&equipChoice,"actual club and ordinary control required");
function reject(label,pair,mutate,hold=null){
 const bad=structuredClone(pair);mutate(bad);assert.equal(zuodingLedger(bad.before,bad.entry.next,bad.entry.action),false,label);
 if(hold!==null)assert.equal(zuodingHold(bad.before,bad.entry.next,bad.entry.action),hold,label);
 assert.throws(()=>certify(bad.before,bad.entry.next,bad.entry.action));
 negative.push({label,pair:bad,hold});
}
const sourceFields=["zhongQueued","zhongConsumed","zhongChecked","zhongOffer"];
const eachSource=(p,change)=>{for(const field of sourceFields)for(const z of p.entry.next.pilot[field])change(z);};
reject("qixi-fake-printed",sourceSample,p=>eachSource(p,z=>z.form="printed"));
reject("qixi-fake-face",sourceSample,p=>eachSource(p,z=>z.face="杀"));
reject("qixi-fake-suit",sourceSample,p=>eachSource(p,z=>z.suit=2));
reject("qixi-replaced-card",sourceSample,p=>eachSource(p,z=>z.card=132));
reject("qixi-wrong-actor",sourceSample,p=>eachSource(p,z=>z.source=2));
reject("qixi-wrong-owner",sourceSample,p=>eachSource(p,z=>z.owner=2));
reject("qixi-forged-token",sourceSample,p=>eachSource(p,z=>z.token++));
reject("qixi-omit-opportunity",sourceSample,p=>{for(const f of sourceFields)p.entry.next.pilot[f]=[];});
reject("qixi-wrong-payment-zone",sourceSample,p=>p.entry.next.transfers.find(m=>m.id===2).src=8);
reject("qixi-unknown-conversion-hold",sourceSample,p=>p.entry.action.name="火杀",7);
reject("qixi-suit-rewrite-hold",sourceSample,p=>p.before.book.push({id:999999,point:"@suit",bindTo:"every",order:{layer:3,priority:65535,later:false},requireAll:[],replace:{set:{n:2}},body:"skip"}),6);
reject("club-fake-queue",clubSample,p=>{p.entry.next.pilot.zhongQueued=structuredClone(sourceSample.entry.next.pilot.zhongQueued);for(const z of p.entry.next.pilot.zhongQueued){z.card=p.entry.action.costs[0];z.token=p.entry.action.stamp;}});
reject("qixi-wrong-reward-source",choiceSample,p=>p.entry.next.pilot.zhongJournal[0].face="杀");
reject("equipped-wrong-payment-zone",equipSample,p=>p.entry.next.transfers.find(m=>m.id===140).src=7);
reject("equipped-wrong-card",equipSample,p=>eachSource(p,z=>z.card=2));
reject("equipped-wrong-face",equipSample,p=>eachSource(p,z=>z.face="古锭刀"));
reject("equipped-wrong-suit",equipSample,p=>eachSource(p,z=>z.suit=2));
reject("equipped-wrong-actor",equipSample,p=>eachSource(p,z=>z.source=2));
reject("equipped-omit",equipSample,p=>{for(const f of sourceFields)p.entry.next.pilot[f]=[];});
reject("equipped-reward-source",equipChoice,p=>p.entry.next.pilot.zhongJournal[0].card=2);
const wire=[sourceSample.entry.next,choiceSample.entry.next,printedSample.entry.next,equipSample.entry.next,equipChoice.entry.next],missing=[];
for(const [i,frame] of wire.entries())for(const field of ["zhongQueued","zhongConsumed","zhongChecked","zhongOffer","zhongJournal"])if(frame.pilot[field].length)for(const name of ["face","form","suit"]){
 const bad=structuredClone(frame);delete bad.pilot[field][0][name];missing.push({label:i+"/"+field+"/"+name,frame:bad});
}
writeFileSync(process.argv[2]??"qixi-wire.json",JSON.stringify({cases,negative,wire,missing}));
console.log("QIXI_REAL_ACTUAL "+JSON.stringify({rows,samples,actualPairs:cases.length,negative:negative.map(x=>x.label),wire:wire.length,missing:missing.length,scope:"exact real hand/equipped Qixi spade, separate accepted and declined terminal paths; true club and ordinary controls; effective rewrite only controlled hold, not observed real behavior; other conversion sources and multi-material not supported"}));
