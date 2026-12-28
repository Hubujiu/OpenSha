// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import * as E from '../../engine/index.ts';
import {sealScenario} from '../../engine/ruleset/pack.ts';
import {activationDomain,lowerActivation} from '../../engine/compat/noname-activation.ts';
const output=resolve(process.argv[2]??'.nsh/activation');mkdirSync(output,{recursive:true});
const sha=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
const sourceScope={sourceCommit:'8bacf20aa4be118c50b573678a53b12bf7e34280',sourceFixture:'11a3d55fd2260fd6ec8b7bd6056cbbe2617b5db8',sourceRun:52227824657,sourceJob:161508450706,
 sourceEvidence:'original Player.logSkill source observable history+target+usage0, queued begin/content/after at usage1; arbitrary sync hooks/AI/source nested movement+phaseBefore not admitted'};
const owner=2,ruleId=181001,hit=181002,startWatch=181003,endWatch=181004,hitName="fixture-strike",skill="portable/activation-alpha",startTitle="begin watcher",endTitle="end watcher";
const lowered=lowerActivation({...activationDomain},{id:ruleId,title:skill,point:"濒死",bindTo:{skill:{name:skill}}},E.actOn({draw:{who:"owner",n:2}}));
const startRule={id:startWatch,title:startTitle,point:"activationBegin",bindTo:"actor",requireAll:[{isCard:{name:skill}}],body:E.askOwner(E.actOn("announce"))};
const endRule={id:endWatch,title:endTitle,point:"activationEnd",bindTo:"actor",requireAll:[{isCard:{name:skill}}],body:E.askOwner(E.actOn("announce"))};
const hitRule={id:hit,title:"fixture hit",point:"卡牌效果",bindTo:{card:{name:hitName}},body:E.actOn({loseHp:{who:"target",n:1}})};
const pack=JSON.parse(E.definePack([lowered,hitRule,startRule,endRule]));
const baseOld=JSON.parse(E.definePack([hitRule]));
const makeScenario=(target,enabled,withWrapper=true)=>{
 const seats=[0,1,2].map(seat=>({team:seat===target?1:0,maxHp:seat===target?1:5,
   general:{name:"LAB-"+seat,hp:seat===target?1:5,gender:"男",faction:"群",skills:[],portable:enabled&&seat===owner?[skill]:[]}}));
 const cards=Array.from({length:96},(_,i)=>i%2?{name:"桃",family:"基本",suit:"♥",rank:1+i%13,effect:{kind:"recover",amount:1}}:
   {name:hitName,suit:"♠",rank:1+i%13,effect:{kind:"program",aim:"any"}});
 return sealScenario({id:"activation-lab-"+target+"-"+enabled+"-"+withWrapper,seats,cards,initialHand:14,drawCount:1,attackLimit:1,baseRange:1,rulePack:JSON.stringify(withWrapper?pack:baseOld)});
};
const rows=[],bundles=[];
function trial(target,enabled,withWrapper){
 const scenario=makeScenario(target,enabled,withWrapper);
 let m=E.newMatch(scenario,0),strike1=0,strike2=0,accepted=0,declined=0,suppressed=0,rescued=0,invalid=0,restored=0,begins=0,ends=0;
 let timeline=[],journal=[...m.state.journal],steps=[...(m.state.activationSteps??[])],frames=[],trace=[];
 function frame(g){frames.push({journalCount:journal.length,stepCount:steps.length,turn:g.turn.number,records:JSON.parse(JSON.stringify(g.activationHistory??[]))});}
 frame(m.state);
 const mark=g=>g.ruleMarks.some(k=>k.id===ruleId&&k.owner===owner);
 const history=g=>(g.activationHistory??[]).find(k=>k.key.id===ruleId&&k.key.owner===owner);
 const save=m=>E.encode(m);
 const evolve=(before,after,type)=>after.events.filter(e=>e.seq>before.sequence&&e.type===type);
 const opened=g=>g.journal.flatMap(x=>x?.step?.label?.automatic?.note?.opened?[x.step.label.automatic.note.opened]:[]);
 const restore=m=>{const r=E.restore(scenario,save(m));assert.deepEqual(r.state,m.state);assert.equal(save(r),save(m));restored++;return r;};
 const reject=(m,a)=>{const r=E.trySubmit(m,a);assert.equal(r.accepted,false);assert.equal(r.match,m);invalid++;};
 function step(a){
  const old=save(m),before=m.state,next=E.submit(m,a);E.checkState(next.state);assert.equal(save(m),old);
  journal.push(...next.state.journal);steps.push(...next.state.activationSteps??[]);frame(next.state);
  trace.push({action:a,state:next.state});m=next;return {before,after:next.state};
 }
 for(let i=0;i<300&&m.state.result===null;i++){
  const g=m.state,q=g.prompt,actions=E.legalActions(g);assert(q&&actions.length);
  if(q.kind==="pick"&&q.title===skill){
   assert(enabled&&withWrapper&&q.actor===owner);assert(!mark(g)&&!history(g));
   const yes=actions[0],no=actions[1],beforeSave=save(m),beforeHand=g.players[owner].hand.slice(),beforeStock=g.drawPile.slice();
   const y=E.submit(m,yes),n=E.submit(m,no);E.checkState(y.state);E.checkState(n.state);
   assert.equal(y.state.prompt?.title,startTitle);assert.equal(n.state.prompt?.kind,"rescue");assert.equal(n.state.prompt?.target,target);
   assert.equal(history(n.state),undefined);assert.equal(mark(n.state),false);assert.equal(n.state.activationSteps?.length??0,0);
   assert.equal(evolve(g,n.state,"skill").length,0);assert.equal(evolve(g,n.state,"draw").length,0);
   const record=history(y.state);assert(record);assert.equal(record.stage,"enter");assert.equal(record.target,target);assert.equal(record.skill,skill);assert.equal(record.source.actor,target);
   assert.equal(record.source.point,"濒死");assert(mark(y.state));
   assert.deepEqual(y.state.activationSteps.map(s=>[s.stage,s.used]),[["log",false],["enter",true]]);
   assert.deepEqual(y.state.players[owner].hand,beforeHand);assert.deepEqual(y.state.drawPile,beforeStock);
   const log=evolve(g,y.state,"skill");assert.equal(log.length,1);assert.deepEqual([log[0].actor,log[0].target,log[0].sourceSkill,log[0].rule],[owner,target,skill,ruleId]);
   const begin=opened(y.state).find(e=>e.event.point==="activationBegin");
   assert.deepEqual(begin.event,{point:"activationBegin",actor:owner,target,name:skill,family:"",amount:ruleId,card:null});
   assert.deepEqual(E.perspective(g,1).actions,[]);reject(m,{...yes,actor:1});reject(m,{...yes,index:99});reject(y,yes);
   // Corrupt an actual activation receipt without mutating any prior game.
   const bad={...y.state,activationSteps:y.state.activationSteps.map((s,j)=>j?{...s,used:false}:s)};
   assert.throws(()=>E.checkState(bad),/Activation step mismatch/);
   const other={...y.state,activationHistory:y.state.activationHistory.map(r=>({...r,target:(target+1)%3}))};
   assert.throws(()=>E.checkState(other),/Invalid activation state/);
   restore(y);restore(n);assert.equal(save(m),beforeSave);m=restore(m);
   const a=declined===0?no:yes;
   if(a.index===0)accepted++;else declined++;
   timeline.push({kind:"activation-choice",turn:g.turn.number,yes:a.index===0,target,revision:g.revision});
   step(a);continue;
  }
  if(q.kind==="pick"&&q.title===startTitle){
   assert.equal(q.actor,owner);assert.equal(history(g)?.stage,"enter");assert(mark(g));
   const top=g.drawPile.slice(-2).reverse(),hand=g.players[owner].hand.slice();
   m=restore(m);const {before,after}=step(actions[begins%2]);
   begins++;
   assert.equal(after.prompt?.title,endTitle);assert.equal(history(after)?.stage,"finish");assert(mark(after));
   assert.deepEqual(after.activationSteps.map(s=>[s.stage,s.used]),[["finish",true]]);
   assert.equal(after.players[owner].hand.length,hand.length+2);assert(top.every(id=>after.players[owner].hand.includes(id)&&!after.drawPile.includes(id)));
   assert.deepEqual(evolve(before,after,"draw").map(e=>[e.actor,e.amount]),[[owner,2]]);
   const end=opened(after).find(e=>e.event.point==="activationEnd");
   assert.deepEqual(end.event,{point:"activationEnd",actor:owner,target,name:skill,family:"",amount:ruleId,card:null});
   timeline.push({kind:"actual-begin-watch-answered",turn:g.turn.number,target,revision:g.revision,yes:actions[(begins-1)%2].index===0});
   continue;
  }
  if(q.kind==="pick"&&q.title===endTitle){
   assert.equal(q.actor,owner);assert.equal(history(g)?.stage,"finish");m=restore(m);
   const {after}=step(actions[0]);assert.equal(after.prompt?.kind,"rescue");assert.equal(after.prompt?.target,target);ends++;
   timeline.push({kind:"actual-end-watch-answered",turn:g.turn.number,target,revision:g.revision});
   continue;
  }
  if(q.kind==="rescue"){
   const response=strike2>=2?null:actions.find(a=>a.type==="respond");
   const a=response??actions.find(a=>a.type==="pass");assert(a);
   if(response){assert.equal(scenario.cards[response.card].name,"桃");assert(g.players[q.actor].hand.includes(response.card));}
   const {before,after}=step(a);
   if(response){assert.equal(after.players[target].hp,1);assert.equal(after.players[target].life,"alive");assert(evolve(before,after,"heal").some(e=>e.actor===target));rescued++;}
   continue;
  }
  if(q.kind==="play"){
   const turn=g.turn.number;assert(turn<=2);
   const want=turn===1?strike1<3:strike2<2;
   if(!want){step(actions.find(a=>a.type==="end"));continue;}
   const a=actions.find(a=>a.type==="play"&&a.target===target&&scenario.cards[a.card].name===hitName);assert(a);
   const marked=mark(g);
   if(turn===1)strike1++;else strike2++;
   if(turn===2&&strike2===1){assert.equal(marked,false);assert.equal(history(g),undefined);}
   const {before,after}=step(a);
   assert(evolve(before,after,"dying").some(e=>e.actor===target));
   if(withWrapper){const w=opened(after).find(x=>x.event.point==="濒死");assert(w);assert.deepEqual(w.keys,enabled&&!marked?[{owner,id:ruleId}]:[]);}
   if(enabled&&withWrapper&&!marked)assert.equal(after.prompt?.title,skill);
   else {assert.equal(after.prompt?.kind,"rescue");suppressed++;}
   continue;
  }
  if(q.kind==="discard"){step(actions[0]);continue;}throw Error("unexpected prompt "+q.kind);
 }
 assert.equal(m.state.result,0);assert.equal(m.state.players[target].life,"dead");assert.equal(rescued,4);
 assert.equal(strike1,3);assert.equal(strike2,2);
 if(enabled&&withWrapper){assert.equal(accepted,2);assert.equal(declined,1);assert.equal(begins,2);assert.equal(ends,2);assert.equal(suppressed,2);assert.deepEqual(steps.map(s=>s.stage),["log","enter","finish","log","enter","finish"]);}
 else {assert.equal(steps.length,0);assert.equal(accepted+declined+begins+ends,0);assert.equal(suppressed,5);assert.equal(m.state.activationHistory,undefined);assert.equal(m.state.activationSteps,undefined);}
 restore(m);
 const bundle={pack:JSON.parse(JSON.stringify(m.state.rules)),seats:scenario.seats.length,cards:scenario.cards.length,journal,steps,frames};
 return {bundle,row:{target,enabled,withWrapper,steps:m.state.revision,accepted,declined,suppressed,rescued,begins,ends,invalid,restored,stageCount:steps.length,journalCount:journal.length,frameCount:frames.length,result:m.state.result,save:sha(save(m)),trace:sha(trace),bundleSha:sha(bundle),timeline}};
}
for(const [target,enabled,withWrapper] of [[1,true,true],[2,true,true],[1,false,true],[1,false,false]]){
 const t=trial(target,enabled,withWrapper);rows.push(t.row);bundles.push(t.bundle);
}
for(let i=0;i<bundles.length;i++)writeFileSync(resolve(output,"bundle-"+i+".json"),JSON.stringify(bundles[i])+"\n");
const bads=[
 ["bare-stage",r=>{r.body=r.body.ask.yes.seq.first;}],
 ["mark-before-log",r=>{const a=r.body.ask.yes.seq,b=a.rest.seq;[a.first,b.first]=[b.first,a.first];}],
 ["wrong-skill",r=>{r.body.ask.yes.seq.first.act.effect.activationStage.skill="forged";}],
 ["wrong-target",r=>{r.body.ask.yes.seq.first.act.effect.activationStage.who="target";}],
 ["missing-finish",r=>{r.body.ask.yes.seq.rest.seq.rest.seq.rest.seq.rest="skip";}],
 ["nested-stage",r=>{r.body.ask.yes.seq.rest.seq.rest.seq.rest.seq.first=structuredClone(r.body.ask.yes.seq.first);}],
 ["missing-guard",r=>{r.requireAll=[];}],
 ["foreign-mark",r=>{r.body.ask.yes.seq.rest.seq.first.act.effect.mark.n=ruleId+1;}],
 ["before-reset",r=>{r.point="回合开始时";}],
 ["decline-effect",r=>{r.body.ask.no=E.actOn("announce");}],
];
for(const [name,mutate] of bads){const b=structuredClone(pack);mutate(b.rules.find(r=>r.id===ruleId));assert.throws(()=>E.readPack(JSON.stringify(b)),/Invalid rule pack/);writeFileSync(resolve(output,"bad-pack-"+name+".json"),JSON.stringify(b)+"\n");}
const receipt={schema:"opensha/noname-activation-native-receipt/1",domain:activationDomain,sourceScope,rows,badPacks:bads.map(x=>x[0]),productionEligible:false,
 scope:"generic typed activation record before usage, real begin/body/end native events and accepted owner-branch, actual portable game/restore/physical movement; source arbitrary synchronous hooks, frequent AI/phaseBefore/complete source nested scheduling not admitted"};
writeFileSync(resolve(output,"receipt.json"),JSON.stringify(receipt,null,2)+"\n");console.log(JSON.stringify(receipt));
