// Exact original real seed1 source and two actual choices. No constructed
// game state, no inject/restore modified state. Negatives mutate proof pairs only.
import assert from "node:assert/strict";
import {writeFileSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {newMatch,chooseBotAction,submit,trySubmit,perspective,restore,encode,checkState} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {printed} from "../engine/abilities/filters.ts";
let observedEquip;
import {huomoSkill,zuodingSkill,zhongHero} from "../engine/abilities/h4c-zhong-binding.ts";
const ver=zhongHero.versionKey,mode=pilotIdentity(5,ver),cases=[],negative=[],rows=[],samples={};
const replayDir=process.argv[3];if(replayDir)mkdirSync(replayDir,{recursive:true});
const digest=s=>createHash("sha256").update(s).digest("hex");
let sourceSample,clubSample,choiceSample,printedSample;
for(const branch of ["decline"]){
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
  }else if(q.kind==="play"&&hero?.life==="alive"&&hero.seat!==q.actor){
   const eligible=a=>a.type==="play"&&a.target!=null&&!a.extra?.length&&!a.via&&!a.materials?.length&&g.players[a.target]?.life==="alive"&&(!(g.zhongHurt??[]).includes(hero.seat)||!(g.zhongHurt??[]).includes(a.target));
   const spade=v.actions.find(a=>eligible(a)&&p.general?.name==="甘宁"&&a.as==="过河拆桥"&&g.scenario.cards[a.card].name!==a.as&&p.hand.includes(a.card)&&printed(g,p,a.card).suit==="♠");
   const club=v.actions.find(a=>eligible(a)&&p.general?.name==="甘宁"&&a.as==="过河拆桥"&&g.scenario.cards[a.card].name!==a.as&&p.hand.includes(a.card)&&printed(g,p,a.card).suit==="♣");
   const ordinary=v.actions.find(a=>eligible(a)&&!a.as&&g.scenario.cards[a.card].suit==="♠"&&printed(g,p,a.card).suit==="♠");
   if(!zSeen&&spade){a=spade;kind="qixi-spade";}
   else if(!clubSeen&&club){a=club;kind="qixi-club";}
   else if(!plainSeen&&ordinary){a=ordinary;kind="ordinary-spade";}
   else a=chooseBotAction(plain);
  }else a=chooseBotAction(plain);
  const before=project(g),action=command(a);
  try{m=submit(m,a);checkState(m.state);}catch(e){console.error("QIXI_REAL_ERROR "+JSON.stringify({branch,rev:g.revision,prompt:q.kind,action,error:String(e),actor:p.general?.versionKey??p.general?.name,raw:a.type==="play"?g.scenario.cards[a.card]:null,effective:a.type==="play"?printed(g,p,a.card).suit:null,inHand:a.type==="play"&&p.hand.includes(a.card),inStorage:a.type==="play"&&p.storage.includes(a.card),gear:p.equipment,zhong:{seat:hero?.seat,life:hero?.life,hurt:g.zhongHurt},phase:g.turn.phase,turn:g.turn.number}));throw e;}
  steps++;const next=project(m.state),pair={branch,before,entry:{action,next}};trace.moves.push({action,next});cases.push(pair);
  // Original pre-hook host validates the ordinary legal command; inspect new source observation only.
  if(g.revision===64){assert.equal(a.type,"play");assert.equal(a.card,140);assert.equal(a.as,"过河拆桥");assert.equal(a.target,2);assert.equal(p.general.name,"甘宁");assert.equal(p.equipment.weapon,140);assert.ok(!p.hand.includes(140)&&!p.storage.includes(140));assert.equal(printed(g,p,140).suit,"♠");
    const move=next.transfers.find(m=>m.id===140&&m.src===8&&m.dst===2);assert.ok(move&&!move.bottom);assert.notEqual(m.state.players[1].equipment.weapon,140);
    const event=m.state.events.find(e=>e.seq>g.sequence&&e.type==="play"&&e.actor===1&&e.card===140&&e.as==="过河拆桥");assert.ok(event);
    assert.ok(!next.pilot.zhongQueued.some(z=>z.token===64));assert.deepEqual(restore(mode,encode(m)).state,m.state);
    observedEquip={seed:1,revision:g.revision,actor:p.seat,actorName:p.general.name,target:a.target,raw:g.scenario.cards[140],effective:printed(g,p,140).suit,beforeGear:p.equipment,afterGear:m.state.players[1].equipment,command:action,payment:move,event,priorHurt:before.pilot.zhongHurt,actualNextPrompt:m.state.prompt?.kind,queued:next.pilot.zhongQueued,checked:next.pilot.zhongChecked,sourceRetained:next.resolving.includes(140)};console.log("QIXI_EQUIPPED_FIXED_ACTUAL "+JSON.stringify(observedEquip));
  }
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
assert.ok(observedEquip,"fixed equipped source not reproduced");console.log("QIXI_EQUIPPED_FIXED_TERMINAL "+JSON.stringify({rows,observedEquip,scope:"actual original pre-Zuoding-hook host, same narrow source runtime hand prefix; no equipped Zuoding queue yet, no certification claim"}));
