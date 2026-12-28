// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import {writeFileSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawnSync} from "node:child_process";
import {actOn,askOwner,definePack,sequence} from "../../engine/ruleset/pack.ts";
import {snapshot,testGuard,signal} from "../../engine/ruleset/core.ts";
import {newMatch,submit,trySubmit,encode,restore} from "../../engine/match.ts";
import {legalActions} from "../../engine/rules.ts";
import {checkState} from "../../engine/invariants.ts";
import {project,certify,command,checkFrame} from "../../engine/kernel.ts";
import {damage} from "../../engine/damage.ts";
import {identity} from "../../standard/identity.ts";
const owner={who:"owner"},seat=i=>({seat:{index:i}}),off={sourceDamageOccurred:{...owner,occurred:false}},on={sourceDamageOccurred:{...owner,occurred:true}};
const damageOp=w=>actOn({damage:{who:w,n:1,element:"normal"}});
const draw=actOn({draw:{...owner,n:2}});
const id=801;
const rejected=[];
const reject=(label,fn)=>{assert.throws(fn);rejected.push(label)};
const variants={
 empty:actOn("announce"),own:damageOp(seat(1)),other:actOn({signal:{name:"another-source"}}),
 lose:actOn({loseHp:{who:seat(1),n:1}}),zero:damageOp(seat(1)),self:damageOp("owner"),
 multiple:sequence(damageOp(seat(1)),damageOp(seat(2))),
};
function config(mode){
 const defs=[
 {id,title:"源伤害试验",point:"主动发动",bindTo:"current",body:variants[mode]},
 {id:803,title:"无来源伤害",point:"end",bindTo:"actor",requireAll:[off],body:askOwner(draw)},
 ];
 if(mode==="other")defs.push({id:802,title:"他人伤害",point:"signal/another-source",bindTo:seat(2),body:damageOp(seat(1))});
 if(mode==="zero")defs.push({id:804,title:"伤害归零",point:"@damage",bindTo:"actor",replace:{fix:{n:0}}});
 return {...identity(5),rulePack:definePack(defs)};
}
function ready(cfg){
 let m=newMatch(cfg,1);while(m.state.draft)m=submit(m,legalActions(m.state)[0]);
 assert.equal(m.state.turn.seat,0);assert(!m.state.scenario.training);assert.equal(m.state.prompt.kind,"play");return m;
}
function restoreExact(cfg,m){const r=restore(cfg,encode(m));assert.deepEqual(project(r.state),project(m.state));return r}
const outcomes=[],leanRows=[];
for(const mode of Object.keys(variants)){
 const cfg=config(mode),prior=ready(cfg),g=prior.state;
 const use=legalActions(g).find(a=>a.type==="activate"&&a.name==="rule#801");assert(use);
 assert.deepEqual(g.turn.damageSources,[]);
 const initialView=snapshot(g);
 const m=submit(prior,use),n=m.state;
 checkState(n);
 const expected=["own","self","multiple"].includes(mode)?[0]:mode==="other"?[2]:[];
 assert.deepEqual(n.turn.damageSources,expected);
 assert.deepEqual(initialView.damageSources,[],"immutable old view");
 assert.equal(n.turn.harm,undefined);
 assert.deepEqual(n.damageCredits.map(x=>[x.source,x.target,x.hp,x.shield]),
   mode==="own"?[[0,1,1,0]]:mode==="other"?[[2,1,1,0]]:mode==="self"?[[0,0,1,0]]:mode==="multiple"?[[0,1,1,0],[0,2,1,0]]:[]);
 const event=signal(n,{point:"end",actor:0}),key={owner:0,id:803},v=snapshot(n);
 assert.equal(testGuard(v,event,key,off),!expected.includes(0));assert.equal(testGuard(v,event,key,on),expected.includes(0));
 for(const guard of [off,on])assert.equal(testGuard({...v,damageSources:null},event,key,guard),false);
 const before=project(g),after=project(n);
 if(expected.length){
  reject(mode+"-forget",()=>certify(before,{...after,damageHistory:{...after.damageHistory,sources:[]}},command(use)));
  reject(mode+"-erase-receipts",()=>certify(before,{...after,damageHistory:{...after.damageHistory,credits:[]}},command(use)));
 }else{
  reject(mode+"-forged-source",()=>certify(before,{...after,damageHistory:{sources:[0],credits:[]}},command(use)));
 }
 reject(mode+"-unknown-downgrade",()=>certify(before,{...after,damageHistory:null},command(use)));
 reject(mode+"-duplicate-source",()=>checkFrame({...after,damageHistory:{...after.damageHistory,sources:[0,0]}}));
 const stale=trySubmit(m,use);assert(!stale.accepted&&stale.match===m);
 let walk=restoreExact(cfg,m);
 const end=legalActions(walk.state).find(a=>a.type==="end");assert(end);walk=submit(walk,end);
 let offer=0;
 for(let steps=0;steps<80&&walk.state.turn.number===g.turn.number;steps++){
  const q=walk.state.prompt;assert(q);
  if(q.kind==="pick"&&q.title==="无来源伤害"){
   assert(!expected.includes(0));assert.equal(q.actor,0);offer++;
   const pending=restoreExact(cfg,walk),answer=legalActions(pending.state).find(a=>a.type==="choose"&&a.index===0);
   assert(answer);const r=submit(pending,answer);
   assert(r.state.events.some(e=>e.seq>pending.state.sequence&&e.type==="draw"&&e.actor===0&&e.amount===2));
   walk=r;
  }else walk=submit(walk,legalActions(walk.state)[0]);
 }
 assert.equal(offer,expected.includes(0)?0:1);
 assert.equal(walk.state.turn.number,g.turn.number+1);
 assert.deepEqual(walk.state.turn.damageSources,[]);
 restoreExact(cfg,walk);
 if(["own","empty"].includes(mode)&&process.argv[2]==="--lean"){
  let replay=newMatch(cfg,g.seed);const row={initial:project(replay.state),moves:[]};
  for(const action of walk.moves){replay=submit(replay,action);row.moves.push({action:command(action),next:project(replay.state)});}
  leanRows.push({mode,row});
 }
 outcomes.push({mode,sources:expected,credits:n.damageCredits.length,offer,owner:0,turnReset:true,restored:true});
}
for(const guard of [{sourceDamageOccurred:{who:"owner",occurred:"false"}},{sourceDamageOccurred:{who:"owner",occurred:false,extra:1}},{sourceDamageOccurred:{who:"any",occurred:true}}])
 reject("bad-rule-guard",()=>definePack([{id:811,title:"bad",point:"end",bindTo:"actor",requireAll:[guard],body:draw}]));
// Direct actual native damage reducer controls from independent fixture state,
// not a client-authorized move or a full game; this tests null attribution and
// the existing shield path, which ordinary identity cards rarely expose.
const directCases=[];
for(const mode of ["source-less","full-shield","zero"]){
 const m=ready(config("empty")),g=m.state,p=g.players[1],hp=p.hp;
 if(mode==="full-shield")p.shield=1;
 const src=mode==="source-less"?null:0;
 damage(g,{kind:"damage",source:src,target:1,damage:mode==="zero"?0:1,nature:"normal",spread:false});
 assert.deepEqual(g.turn.damageSources,mode==="full-shield"?[0]:[]);
 assert.equal(p.hp,hp-(mode==="source-less"?1:0));
 assert.deepEqual(g.damageCredits,mode==="zero"?[]:[{turn:g.turn.number,source:src,target:1,hp:mode==="source-less"?1:0,shield:mode==="full-shield"?1:0}]);
 directCases.push({mode,sources:g.turn.damageSources,credits:g.damageCredits});
}
console.log("NONAME_SOURCE_DAMAGE_NATIVE_OK "+JSON.stringify({outcomes,directCases,rejected,ordinaryIdentity:true,sourceUnrealNotriggerHeld:true,wholeSkillAccepted:false}));
if(process.argv[2]==="--lean"){
 const dir=mkdtempSync(join(tmpdir(),"opensha-source-damage-"));
 try{
  const path=join(dir,"prefix.ndjson");
  function lean(rows,accepted){writeFileSync(path,rows.map(x=>JSON.stringify(x)).join("\n")+"\n");const r=spawnSync(process.argv[3],["prefix",path],{encoding:"utf8",timeout:120000});assert(!r.error);if(accepted)assert.equal(r.status,0,r.stderr);else assert.notEqual(r.status,0,"Lean accepted changed damage history");}
  lean(leanRows.map(x=>x.row),true);
  const bad=structuredClone(leanRows.find(x=>x.mode==="own").row);
  const entry=bad.moves.find(x=>x.next.damageHistory.credits.some(c=>c.source===0));
  assert(entry);entry.next.damageHistory.sources=[];
  lean([bad],false);
  console.log("NONAME_SOURCE_DAMAGE_LEAN_OK "+JSON.stringify({realPrefixes:leanRows.length,forgedSourceSetRejected:true}));
 }finally{rmSync(dir,{recursive:true,force:true});}
}
