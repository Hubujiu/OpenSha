// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const dir=resolve(process.argv[2]),git=(...a)=>execFileSync("git",["-C",dir,...a],{encoding:"utf8"}).trim();
assert.equal(git("rev-parse","HEAD"),"b4d4f4d220772b09362a5d91a15752358bebba99");
assert.equal(git("rev-parse","HEAD^{tree}"),"625874c3a23bdf984891e8ad59e27e9ff52ce360");
const E=await import(pathToFileURL(resolve(dir,"engine/index.ts"))),{sealScenario}=await import(pathToFileURL(resolve(dir,"engine/ruleset/pack.ts")));
const target=1,hitName="fixture-strike",hitRule={id:181002,title:"fixture hit",point:"卡牌效果",bindTo:{card:{name:hitName}},body:E.actOn({loseHp:{who:"target",n:1}})};
const seats=[0,1,2].map(seat=>({team:seat===target?1:0,maxHp:seat===target?1:5,
 general:{name:"LAB-"+seat,hp:seat===target?1:5,gender:"男",faction:"群",skills:[],portable:[]}}));
const cards=Array.from({length:96},(_,i)=>i%2?{name:"桃",family:"基本",suit:"♥",rank:1+i%13,effect:{kind:"recover",amount:1}}:
 {name:hitName,suit:"♠",rank:1+i%13,effect:{kind:"program",aim:"any"}});
const scenario=sealScenario({id:"activation-lab-1-false-false",seats,cards,initialHand:14,drawCount:1,attackLimit:1,baseRange:1,rulePack:JSON.stringify(JSON.parse(E.definePack([hitRule])))});
let m=E.newMatch(scenario,0),strike1=0,strike2=0,trace=[];
while(m.state.result===null){
 const g=m.state,q=g.prompt,actions=E.legalActions(g);assert(q&&actions.length);
 let a;
 if(q.kind==="play"){
  assert(g.turn.number<=2);const want=g.turn.number===1?strike1<3:strike2<2;
  if(want){a=actions.find(a=>a.type==="play"&&a.target===target&&scenario.cards[a.card].name===hitName);if(g.turn.number===1)strike1++;else strike2++;}
  else a=actions.find(a=>a.type==="end");
 }else if(q.kind==="rescue"){a=strike2>=2?null:actions.find(a=>a.type==="respond");a??=actions.find(a=>a.type==="pass");}
 else if(q.kind==="discard")a=actions[0];
 else throw Error("unexpected prompt "+q.kind);
 assert(a);m=E.submit(m,a);E.checkState(m.state);trace.push({action:a,state:m.state});
}
assert.equal(m.state.result,0);assert.equal(m.state.revision,17);
const sha=x=>createHash("sha256").update(typeof x==="string"?x:JSON.stringify(x)).digest("hex");
const save=sha(E.encode(m)),digest=sha(trace);
assert.equal(save,"82d4552901d44f665d1b79e54750e06d407fc0bb93b1a8107a8bb3e13416df3f");
assert.equal(digest,"c7684d8fe6cd44930e12d184508d3f3c89a529369fb0889ac8ecf35269378d33");
assert.deepEqual(E.restore(scenario,E.encode(m)).state,m.state);
console.log(JSON.stringify({oldMain:git("rev-parse","HEAD"),newActualHost:"7d8346e956934663da916bcdc0925942fcbead7d",oldRuleExactSave:save,oldRuleExactTrace:digest,steps:17,terminal:0,identicalNativeState:true}));
