// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {createRequire} from "node:module";
import {createRoleReadQuery} from "./role-read-query.ts";
const require=createRequire(import.meta.url),acorn=require("internal/deps/acorn/acorn/dist/acorn");
const SOURCE="8bacf20aa4be118c50b573678a53b12bf7e34280",NATIVE="b4d4f4d220772b09362a5d91a15752358bebba99",TREE="625874c3a23bdf984891e8ad59e27e9ff52ce360";
const sourceRepo=resolve(process.argv[2]),nativeRepo=resolve(process.argv[3]);
const paths={"apps/core/noname/library/element/player.js":"4351b4824b6c4b7128d1009d9c981271734c78fe","apps/core/noname/get/is.js":"f0f0acf4727ad6d39f80b43f2843c762437ace25"};
const git=(r,args)=>execFileSync("git",["-C",r,...args],{maxBuffer:32*1024*1024});
assert.equal(git(sourceRepo,["rev-parse",SOURCE+"^{commit}"]).toString().trim(),SOURCE);
assert.equal(git(nativeRepo,["rev-parse","HEAD"]).toString().trim(),NATIVE);
assert.equal(git(nativeRepo,["rev-parse","HEAD^{tree}"]).toString().trim(),TREE);
assert.equal(git(nativeRepo,["status","--porcelain"]).toString(),"");
const src={};
for(const [p,blob] of Object.entries(paths)){
 assert.equal(git(sourceRepo,["rev-parse",SOURCE+":"+p]).toString().trim(),blob);
 const raw=git(sourceRepo,["cat-file","blob",blob]);assert.equal(createHash("sha1").update("blob "+raw.length+"\0").update(raw).digest("hex"),blob);src[p]=raw.toString();
}
function methods(text,name,wanted){
 const c=acorn.parse(text,{ecmaVersion:"latest",sourceType:"module"}).body.find(x=>["ExportNamedDeclaration","ExportDefaultDeclaration"].includes(x.type)&&x.declaration?.id?.name===name)?.declaration;
 assert.equal(c.type,"ClassDeclaration");
 return wanted.map(k=>{const entries=c.body.body.filter(n=>n.type==="MethodDefinition"&&!n.computed&&n.key.name===k);assert.equal(entries.length,1,k);return text.slice(entries[0].start,entries[0].end);}).join(",\n");
}
const lifeNames=["isIn","isAlive","isDead","isDamaged","isHealthy","isLinked","getHp","getDamagedHp"];
const roleMethods=methods(src[Object.keys(paths)[0]],"Player",[...lifeNames,"isOut","isTurnedOver","countMark","hasMark","hasSkill"]);
const isMethods=methods(src[Object.keys(paths)[1]],"Is",["linked2"]);
const klass=xs=>({contains:x=>xs.includes(x)});
function sourceFixture(p,layout){
 const game={chess:false,layout:"default",expandSkills:skills=>skills.includes("fixture_group")?[...skills,"fixture_sub"]:skills};
 const lib={config:{link_style2:layout===1?"rotate":"other"}},ui={arena:{classList:klass([])}};
 const get={is:Function("game","lib","ui","return ({"+isMethods+"});")(game,lib,ui)};
 const PM=Function("get","game","return ({"+roleMethods+"});")(get,game);
 const classes=[...(p.life==="dead"?["dead"]:[]),...(p.linked?[layout===1?"linked":"linked2"]:[]),...(p.faceDown?["turnedover"]:[])];
 return Object.assign({hp:p.hp,maxHp:p.maxHp,storage:{nohp:false},dataset:{position:String(p.seat)},classList:klass(classes),getSkills:()=>["fixture_group"]},PM);
}
const api=await import(pathToFileURL(resolve(nativeRepo,"engine/index.ts"))),{identity}=await import(pathToFileURL(resolve(nativeRepo,"standard/identity.ts")));
const SC=identity(),CONTEXT={schema:"identity-visible-life/1",noOutOrRemoved:true,noNoHp:true,logicalLinkKnown:true};
const stats={games:0,moves:0,snapshots:0,sourceComparisons:0,booleanComparisons:0,hpComparisons:0,holds:0,restores:0,dying:0,dead:0,injured:0,healthy:0,negativeHp:0,linked:0,unlinked:0,fixtureSourceNegatives:0,byOp:{}};
const cover=(op)=>{stats.sourceComparisons++;stats.byOp[op]=(stats.byOp[op]??0)+1;};
for(const seed of [0,1,2,3,4,5,6,7]){
 let m=api.newMatch(SC,seed),stale=null,seenRevision=-1,seenLinked=false;
 function audit(){
  const g=m.state;if(g.draft||g.revision===seenRevision)return;seenRevision=g.revision;
  const before=api.encode(m);
  for(let viewer=0;viewer<g.players.length;viewer++){
   const q=createRoleReadQuery(api,()=>m,viewer,CONTEXT),pview=api.perspective(g,viewer);
   for(const p of pview.players){
    if(p.life==="dying")stats.dying++;if(p.life==="dead")stats.dead++;if(p.hp<p.maxHp)stats.injured++;else stats.healthy++;if(p.hp<0)stats.negativeHp++;
    if(p.linked)stats.linked++;else stats.unlinked++;
    const expected0=sourceFixture(p,0),expected1=sourceFixture(p,1);
    for(const name of lifeNames){
     const op="player."+name;
     if(name==="getHp"||name==="getDamagedHp"){
      for(const raw of [undefined,false,true]){
       const expected=expected0[name](raw);assert.equal(expected1[name](raw),expected);
       assert.deepEqual(q.query({op,seat:p.seat,...(raw===undefined?{}:{raw})}),{status:"ok",kind:"number",value:expected});cover(op);stats.hpComparisons++;
      }
     }else{
      const expected=expected0[name]();assert.equal(expected1[name](),expected);
      assert.deepEqual(q.query({op,seat:p.seat}),{status:"ok",kind:"boolean",value:expected});cover(op);stats.booleanComparisons++;
     }
    }
   }
   for(const op of ["player.hasSkill","player.countMark","player.hasMark","player.getStorage","player.getSkills","player.isOut","player.isRest","player.isDying","player.isTurnedOver"]){
    assert.equal(q.query({op,seat:viewer,...(/Skill|Mark|Storage/.test(op)?{key:"unknown"}:{})}).status,"hold");stats.holds++;
   }
   assert.equal(q.query({op:"player.getHp",seat:viewer,raw:"true"}).status,"hold");stats.holds++;
   assert.equal(q.query({op:"player.isIn",seat:999}).status,"hold");stats.holds++;
   const absent=createRoleReadQuery(api,()=>m,viewer);
   assert.equal(absent.query({op:"player.isDamaged",seat:viewer}).status,"hold");stats.holds++;
  }
  assert.equal(api.encode(m),before,"read-only role queries changed native game");
  const restored=api.restore(SC,before),original=createRoleReadQuery(api,()=>m,0,CONTEXT),cold=createRoleReadQuery(api,()=>restored,0,CONTEXT);
  for(const p of g.players)assert.deepEqual(cold.query({op:"player.getHp",seat:p.seat,raw:true}),original.query({op:"player.getHp",seat:p.seat,raw:true}));
  stats.restores++;stats.snapshots++;stale=original;
 }
 while(m.state.prompt&&m.state.result===null&&m.state.revision<1500){
  const g=m.state,q=g.prompt,view=api.perspective(g,q.actor);
  if(!g.draft&&(g.revision%14===0||g.players.some(p=>p.life==="dying")||!seenLinked&&g.players.some(p=>p.linked)))audit();
  if(g.players.some(p=>p.linked))seenLinked=true;
  let action=api.chooseBotAction(view);
  if(q.kind==="play"){
   const chooseLink=view.actions.find(a=>a.type==="play"&&g.scenario.cards[a.card]?.name==="铁索连环"&&a.target!==null&&a.target!==undefined&&!g.players[a.target].linked);
   const wine=view.actions.find(a=>a.type==="play"&&g.scenario.cards[a.card]?.name==="酒");
   if(chooseLink)action=chooseLink;else if(wine)action=wine;
  }
  m=api.submit(m,action);api.checkState(m.state);stats.moves++;
  if(stale){assert.deepEqual(stale.query({op:"player.isAlive",seat:0}),{status:"hold",reason:"stale-native-snapshot"});stale=null;stats.holds++;}
 }
 assert.notEqual(m.state.result,null);audit();stats.games++;
}
// Real source methods explicitly demonstrate why unsupported context must not be guessed.
const s=sourceFixture({seat:0,hp:-2,maxHp:4,life:"dying",linked:false},0);
assert.equal(s.getHp(),0);assert.equal(s.getHp(true),-2);assert.equal(s.getDamagedHp(),4);assert.equal(s.getDamagedHp(true),6);stats.fixtureSourceNegatives++;
s.classList=klass(["out"]);assert.equal(s.isAlive(),true);assert.equal(s.isIn(),false);stats.fixtureSourceNegatives++;
s.classList=klass([]);s.removed=true;assert.equal(s.isIn(),false);stats.fixtureSourceNegatives++;
s.storage.nohp=true;assert.equal(s.isDamaged(),false);assert.equal(s.isHealthy(),true);stats.fixtureSourceNegatives++;
s.storage.source_mark=[{},{}];assert.equal(s.countMark("source_mark"),2);assert.equal(s.hasMark("source_mark"),true);s.storage.source_mark=0;assert.equal(s.hasMark("source_mark"),false);stats.fixtureSourceNegatives++;
assert.equal(s.hasSkill("fixture_sub"),true);assert.equal(s.hasSkill("counttrigger"),true);stats.fixtureSourceNegatives++; // synthetic expansion context, not native skills proof
assert.ok(stats.games===8&&stats.dying>0&&stats.dead>0&&stats.injured>0&&stats.healthy>0&&stats.linked>0&&stats.unlinked>0);
console.log(JSON.stringify({sourceCommit:SOURCE,nativeCommit:NATIVE,nativeTree:TREE,sourceBlobs:paths,scope:"public visible ordinary identity; actual frozen source methods on minimal DOM-shaped fixture + real native complete games; no full upstream bootstrap",...stats,productionEligible:false,mediaReads:0,hasSkillAndMarkSourceBinding:"hold"}));
