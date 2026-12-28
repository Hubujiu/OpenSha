// SPDX-License-Identifier: GPL-3.0-only
// Run exact upstream scheduler core with synthetic outer seats/skills/chooser.
// Not a complete Noname application, no media and no OpenSha scheduler.
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL,fileURLToPath} from "node:url";
import {registerHooks,stripTypeScriptTypes} from "node:module";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
import * as env from "./host-fixture.mjs";
const root=resolve(process.argv[2]??"");
const ts=(await import(pathToFileURL(resolve(process.env.TS_COMPILER_PATH??"")).href)).default;
assert.equal(ts.version,"5.9.3","pinned TypeScript compiler");
const source="8bacf20aa4be118c50b573678a53b12bf7e34280";
assert.equal(execFileSync("git",["-C",root,"rev-parse","HEAD"],{encoding:"utf8"}).trim(),source);
const dir=resolve(root,"apps/core/noname");
const pins={
 "game/index.js":"4104a4ef8ca604094676ee3479e897dfd142ff3c",
 "get/index.js":"2aa678d3d8be792ec9972784fe00c9f9192797b5",
 "init/polyfill.ts":"dc294b901be574894ebb731b19ebdd0cd7e98d44",
 "library/element/GameEvent/GameEventManager.ts":"e4794554f55676e28ba401bdac876f5f6b1d08dc",
 "library/element/GameEvent/compilers/ArrayCompiler.ts":"284eb4e6a2bb4d5045597b40f2e4f4c14e44c303",
 "library/element/GameEvent/compilers/AsyncCompiler.ts":"03b5a09e3e0a97291a5127f9c37aaaff42d8782e",
 "library/element/GameEvent/compilers/ContentCompiler.ts":"65ba47ca9db78de8cfdfaa548a7853beda3237af",
 "library/element/GameEvent/compilers/ContentCompilerBase.ts":"c7cdc6a08943539f4c299cca9f373dfba826460b",
 "library/element/GameEvent/compilers/IContentCompiler.ts":"2f1482240cbc15e59a8954ca9c235ddc9ba52029",
 "library/element/GameEvent/compilers/StepCompiler.ts":"254fce8da89d62706eb29f502e37024e84060d3c",
 "library/element/content.ts":"b8bbd780a0085f8d6a9ae54787bf9583e8633bc0",
 "library/element/gameEvent.ts":"c5282df24855b47bd60eaf3774230a2ffbabc640",
 "library/element/player.js":"4351b4824b6c4b7128d1009d9c981271734c78fe",
 "library/index.js":"7f87dd7b19c2ab8d5e029d61e127353fdd0b81d5"
};
const contents=new Map();
for(const [path,blob] of Object.entries(pins)){
 const b=readFileSync(resolve(dir,path));
 assert.equal(createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex"),blob,path);
 contents.set(path,b.toString("utf8"));
}
const fixture=new URL("./host-fixture.mjs",import.meta.url).href;
const fromPath=path=>pathToFileURL(resolve(dir,path)).href;
const urls=new Set(Object.keys(pins).map(fromPath));
const redirected=[];
registerHooks({
 resolve(spec,context,next){
  const parent=context.parentURL??"";
  if(spec==="noname"||spec==="@/util/index.js"||spec==="@/util/sandbox.js"||(parent===fromPath("library/element/gameEvent.ts")&&spec==="./index.js")||(parent===fromPath("library/element/content.ts")&&spec==="./player.js")){
   redirected.push({from:parent.replace(dir,"<source>"),specifier:spec});return {url:fixture,shortCircuit:true};
  }
  if(spec.startsWith(".")&&parent.startsWith(pathToFileURL(dir).href)){
   const url=new URL(spec,parent);let pathname=fileURLToPath(url);
   if(!existsSync(pathname)&&pathname.endsWith(".js"))pathname=pathname.slice(0,-3)+".ts";
   if(existsSync(pathname))return {url:pathToFileURL(pathname).href,shortCircuit:true};
  }
  return next(spec,context);
 },
 load(url,context,next){
  if(urls.has(url)&&url.endsWith(".ts")){
   const text=readFileSync(fileURLToPath(url),"utf8");
   return {format:"module",source:ts.transpileModule(text,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022,verbatimModuleSyntax:false}}).outputText,shortCircuit:true};
  }
  return next(url,context);
 }
});
const {_status,game,get,lib,ui,Player}=env;
globalThis.HTMLDivElement=class {};
const names=["_status","game","get","lib","ui"];
const values=[_status,game,get,lib,ui];
const nativeRanges=[];
const chunk=(path,a,b)=>{
 const body=contents.get(path).split("\n").slice(a-1,b).join("\n");
 nativeRanges.push({path,from:a,to:b,sha256:createHash("sha256").update(body).digest("hex")});
 return body;
};
const method=(path,a,b,name)=>{
 const raw=chunk(path,a,b);
 const code=stripTypeScriptTypes("const object={\n"+raw+"\n};",{mode:"transform"});
 return Function(...names,code+"\nreturn object["+JSON.stringify(name)+"];")(...values);
};
const {GameEvent,GameEventManager}=await import(fromPath("library/element/gameEvent.ts"));
const {Content}=await import(fromPath("library/element/content.ts"));
assert.equal(typeof GameEvent.prototype.trigger,"function");
assert.equal(typeof Content.arrangeTrigger,"function");
assert.equal(typeof Content.createTrigger,"function");
assert.equal(typeof GameEvent.prototype.forResult,"function");
const poly=chunk("init/polyfill.ts",430,519)+"\n"+chunk("init/polyfill.ts",600,614);
Function(...names,stripTypeScriptTypes(poly,{mode:"transform"}))(...values);
const emptyClass=class {};
Object.assign(lib,{element:{GameEvent,Player,Card:emptyClass,VCard:class {},Button:class {},Dialog:class {},content:Content,contents:{}},skill:{global:[]},translate:{},card:{},natureSeparator:"|",nature:new Set(),experimental:{symbol:{itemType:Symbol("itemType")}},config:{ignore_error:false,debug:false},phaseName:[],hookmap:{},hook:{globalskill:{}},relatedTrigger:{},announce:{publish(){}}});
Object.assign(get,{
 info:skill=>lib.skill[skill],is:{object:x=>x!==null&&typeof x==="object"&&!Array.isArray(x)},
 mode:()=> "identity",skillTranslation:(skill)=>lib.translate[skill],
 itemtype:method("get/index.js",3213,3283,"itemtype"),
 priority:method("get/index.js",621,647,"priority"),
 distance:method("get/index.js",3665,3779,"distance")
});
lib.filter={filterTrigger:method("library/index.js",10679,10775,"filterTrigger")};
lib.sort={seat:method("library/index.js",11810,11821,"seat")};
Object.assign(game,{online:false,chess:false,dead:[],players:[],globalEventHandlers:{addHandlerToEvent(){}},
 createEvent:method("game/index.js",6011,6020,"createEvent"),
 createTrigger:method("game/index.js",5983,6004,"createTrigger"),
 expandSkills:method("game/index.js",10165,10186,"expandSkills"),
 getGlobalHistory:method("game/index.js",1291,1310,"getGlobalHistory")
});
const actualChooseControl=method("library/element/player.js",6918,6954,"chooseControl");
Object.defineProperty(_status,"event",{get(){return _status.eventManager.getStatusEvent()},set(e){_status.eventManager.setStatusEvent(e)}});
async function scenario(name,{phase=true,invalidate=false,cancelIndexed=false}={}){
 const commits=[],choices=[],costs=[];
 const A=new Player("A",0,["aHigh","lastA"]),B=new Player("B",1,["firstB","bIndexed"]),C=new Player("C",2,["cOne","cTwo"]);
 game.players=[A,B,C];[A,B,C].forEach((p,i)=>p.nextSeat=game.players[(i+1)%3]);game.me=A;
 Object.assign(_status,{eventManager:new GameEventManager(),pauseManager:{async waitPause(){}},gameDrawed:true,video:false,connectMode:false,globalHistory:[{everything:[]}],currentPhase:phase?C:undefined});
 const commit=(skill,extra)=>async(event,trigger,player)=>{
  commits.push({skill,owner:player.playerid,event:event.name,parent:event.parent?.name,indexed:event.indexedData??null});
  if(extra)extra(trigger);
 };
 const info=(skill,priority,extra={})=>({trigger:{global:"oracleTrigger"},priority,forced:true,popup:false,content:commit(skill),...extra});
 lib.skill={global:[],
  firstB:info("firstB",-10,{firstDo:true}),lastA:info("lastA",100,{lastDo:true}),
  aHigh:info("aHigh",20),
  cOne:info("cOne",1,{filter:()=>!C.storage.invalid}),
  cTwo:info("cTwo",1,{content:commit("cTwo",()=>{if(invalidate)C.storage.invalid=true;})}),
  bIndexed:info("bIndexed",3,{forced:false,getIndex:()=>2,async cost(event,trigger,player){
   costs.push({owner:player.playerid,indexed:event.indexedData});event.result={bool:!cancelIndexed};
  }})
 };
 lib.translate=Object.fromEntries(Object.keys(lib.skill).filter(x=>x!=="global").map(x=>[x,x]));
 lib.hookmap={oracleTrigger:true};lib.hook={globalskill:{}};
 for(const p of game.players)lib.hook[p.playerid+"_global_oracleTrigger"]=p.skills.slice();
 for(const p of game.players)p.chooseControl=function(...args){
  const e=actualChooseControl.apply(this,args);assert.ok(e instanceof GameEvent);
  choices.push({event:e.name,owner:this.playerid,controls:e.controls.slice(),parent:e.parent?.name});
  // Script only the input. Native chooseControl content computes result.index and
  // native arrangeTrigger consumes it through the actual event promise.
  e.choice=e.controls.indexOf("cTwo");assert.equal(e.choice,1);
  return e;
 };
 const rootEvent=game.createEvent("oracleRoot",false);rootEvent.source=A;rootEvent.player=B;
 let arranged;
 rootEvent.setContent(async event=>{arranged=event.trigger("oracleTrigger");assert.ok(arranged instanceof GameEvent);await arranged;});
 await rootEvent.start();
 assert.ok(arranged.finished);assert.equal(_status.eventManager.eventStack.length,0);
 const groups=arranged.doingList.map(g=>({owner:typeof g.player==="string"?g.player:g.player.playerid,done:g.doneList.map(i=>({skill:i.skill,owner:i.player.playerid,indexed:i.indexedData??null})),pending:g.todoList.map(i=>i.skill)}));
 const nativeHistory=_status.globalHistory[0].everything.map(e=>({name:e.name,player:e.player?.playerid??null,parent:e.parent?.name??null,index:e.result?.index??null,result:e.result==="cancelled"?"cancelled":null}));
 const output={name,phase:phase?"C":null,source:"A",groups,choices,commits,costs,nativeHistory};
 console.log("NONAME_SCHEDULER_ACTUAL "+JSON.stringify(output));
 return output;
}
const plain=await scenario("phase-before-source");
const changed=await scenario("recheck-and-index-cancel",{invalidate:true,cancelIndexed:true});
const fallback=await scenario("source-fallback",{phase:false});
const committed=x=>x.commits.map(e=>e.skill);
// Assertions constrain the actual source execution. They do not generate its output.
assert.deepEqual(plain.groups.map(g=>g.owner),["firstDo","C","A","B","lastDo"]);
assert.deepEqual(committed(plain),["firstB","cTwo","cOne","aHigh","bIndexed","bIndexed","lastA"]);
assert.deepEqual(plain.choices,[{event:"chooseControl",owner:"C",controls:["cOne","cTwo"],parent:"arrangeTrigger"}]);
assert.ok(plain.nativeHistory.some(e=>e.name==="chooseControl"&&e.index===1));
assert.equal(plain.costs.length,2);
assert.deepEqual(committed(changed),["firstB","cTwo","aHigh","lastA"]);
assert.equal(changed.costs.length,1);
assert.equal(changed.groups.find(g=>g.owner==="B").done.filter(x=>x.skill==="bIndexed").length,2);
assert.ok(changed.nativeHistory.some(e=>e.name==="trigger"&&e.result==="cancelled"));
assert.deepEqual(fallback.groups.map(g=>g.owner),["firstDo","A","B","C","lastDo"]);
assert.deepEqual(committed(fallback),["firstB","aHigh","bIndexed","bIndexed","cTwo","cOne","lastA"]);
console.log("NONAME_SCHEDULER_SCOPE "+JSON.stringify({source,verifiedBlobs:Object.keys(pins).length,nativeRanges,redirectedImports:redirected.length,scenarios:3,commits:[plain,changed,fallback].map(x=>x.commits.length),actualNativeCoreExecuted:true,fullApplicationExecuted:false,syntheticOuterPlayersSkillsAndInput:true}));
