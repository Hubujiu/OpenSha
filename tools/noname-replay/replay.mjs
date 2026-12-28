// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import vm from "node:vm";
import {stripTypeScriptTypes} from "node:module";
import {lock,digest,load} from "./source.mjs";
const schema="opensha-noname-replay-boundary/1";
// Deliberately strict JSON value domain: don't silently drop undefined/NaN or reorder arrays.
function strictValue(v){
 if(v===null||typeof v==="string"||typeof v==="boolean")return v;
 if(typeof v==="number"){assert.ok(Number.isFinite(v)&&!Object.is(v,-0),"non-finite or -0 boundary value");return v;}
 if(Array.isArray(v)){assert.equal(v.length,Object.keys(v).length,"sparse or extra array property");return v.map(strictValue);}
 assert.equal(Object.prototype.toString.call(v),"[object Object]","non-JSON boundary value");
 assert.ok(!Object.getOwnPropertySymbols(v).length,"symbol keys unsupported");
 const obj=Object.create(null);for(const [k,d] of Object.entries(Object.getOwnPropertyDescriptors(v))){assert.ok(d.enumerable&&"value" in d,"non-data boundary property");assert.ok(!["__proto__","constructor","prototype"].includes(k),"reserved boundary property");obj[k]=strictValue(d.value);}
 return obj;
}
const encoded=v=>JSON.stringify(strictValue(v));
const stable=v=>JSON.parse(encoded(v));
const requireMatch=(a,b,msg)=>assert.equal(encoded(a),encoded(b),msg);
function stream({expected=null,random,clock}){
 let step=-1,pos=0,entries=[];
 const put=(kind,value)=>{const e=stable({ordinal:pos,step,kind,value});if(expected){assert.ok(pos<expected.length,"unexpected "+kind+" after tape end");requireMatch(e,expected[pos],"replay mismatch at "+pos+" "+kind);}entries.push(e);pos++;return value;};
 function read(kind,provider,validate){
  let value;if(expected){const next=expected[pos];assert.equal(next?.kind,kind,"source call order mismatch");value=next.value;}else value=provider();
  assert.ok(validate(value),"invalid "+kind+" value");put(kind,value);return value;
 }
 return {entries,step:n=>{step=n;},put,random:()=>read("random",random,x=>typeof x==="number"&&x>=0&&x<1),clock:()=>read("clock",clock,x=>Number.isSafeInteger(x)&&Math.abs(x)<=8640000000000000),finish:()=>{if(expected)assert.equal(pos,expected.length,"unconsumed tape entries");}};
}
const strip=s=>stripTypeScriptTypes(s,{mode:"strip"});
const paths={event:"apps/core/noname/library/element/gameEvent.ts",manager:"apps/core/noname/library/element/GameEvent/GameEventManager.ts"};
async function setup(source,tape,initial){
 const context=vm.createContext({__random:tape.random,__clock:tape.clock,__notice:(kind,v)=>tape.put(kind,v)},{name:"noname-source-boundary",codeGeneration:{strings:false,wasm:false}});
 const run=s=>vm.runInContext(s,context,{timeout:1000});
 run(`
   const NativeDate=Date;
   Date=class extends NativeDate {constructor(...args){super(...(args.length?args:[__clock()]));}static now(){return __clock();}};
   Object.defineProperty(Math,"random",{value:()=>__random(),writable:false,configurable:false});
   for(const k of ["setTimeout","setInterval","queueMicrotask","requestAnimationFrame","fetch","WebSocket","localStorage","sessionStorage","indexedDB","crypto","performance","document","window"]){Object.defineProperty(globalThis,k,{get(){throw Error("unsupported environment boundary: "+k);}});}
   const lib={status:{globalId:${initial.globalId},date:new Date(${initial.startTime}),dateDelayed:${initial.delayed}},element:{},
    announce:{publish(kind,values){__notice("event-publish",{kind,current:values[0]?.name??null,previous:values[1]?.name??null});}}};
   const game={online:false,globalEventHandlers:{addHandlerToEvent(event){__notice("event-created",{name:event.name});}}};
   const get={};const _status={};const ui={};
 `);
 // The eight pinned files are verified, but only exact fragments and two original TS modules execute.
 const f=source.fragments;
 run("Object.assign(get,{"+["rand","id","time","utc"].map(k=>f.get(k)).join(",")+"});Object.assign(lib,{"+f.get("getUTC")+"});");
 run(strip(f.get("arrayRemove")+"\n"+f.get("arrayRandom")));
 const modules=new Map();
 const synth=(specifier,exports)=>new vm.SyntheticModule(Object.keys(exports),function(){for(const [k,v] of Object.entries(exports))this.setExport(k,v);},{context,identifier:specifier});
 const disabled=()=>{throw Error("unsupported engine dependency");};
 modules.set("noname",synth("noname",{lib:run("lib"),game:run("game"),get:run("get"),_status:run("_status"),ui:run("ui")}));
 modules.set("./index.js",synth("./index.js",{Player:disabled}));
 modules.set("./GameEvent/compilers/ContentCompiler.js",synth("compiler",{default:disabled}));
 modules.set("./GameEvent/compilers/IContentCompiler.js",synth("compiler-types",{EventCompileable:undefined,EventCompiledContent:undefined}));
 for(const [key,path] of Object.entries(paths))modules.set(key,new vm.SourceTextModule(strip(source.files.get(path)),{context,identifier:path}));
 const resolve=specifier=>modules.get(specifier==="../gameEvent.js"?"event":specifier==="./GameEvent/GameEventManager.js"?"manager":specifier);
 await modules.get("event").link(specifier=>{const module=resolve(specifier);assert.ok(module,"unapproved import "+specifier);return module;});
 await modules.get("event").evaluate({timeout:1000});
 context.NativeGameEvent=modules.get("event").namespace.GameEvent;context.NativeManager=modules.get("manager").namespace.default;
 run("lib.element.GameEvent=NativeGameEvent;_status.eventManager=new NativeManager();Object.defineProperty(_status,\"event\",Object.getOwnPropertyDescriptor((class {"+f.get("statusEvent")+"}).prototype,\"event\"));Object.assign(game,{"+f.get("createEvent")+"});");
 run(`const events=Object.create(null);const state={deck:[],hand:[],ids:[]};
 function snapshot(){return {globalId:lib.status.globalId,clockDelayed:lib.status.dateDelayed,dateDelaying:lib.status.dateDelaying?.getTime()??null,deck:[...state.deck],hand:[...state.hand],ids:[...state.ids],manager:{root:_status.eventManager.rootEvent?.name??null,current:_status.eventManager.getStatusEvent()?.name??null,temp:_status.eventManager.tempEvent?.name??null,stack:_status.eventManager.eventStack.map(e=>e.name)},events:Object.values(events).map(e=>({name:e.name,parent:e.parent?.name??null,next:e.next.map(c=>c.name),set:[...e._set],triggered:e._triggered,finished:e.finished}))};}
 function apply(a){
   switch(a.op){
   case "deck": state.deck=a.cards.slice();return state.deck.slice();
   case "shuffle": return state.deck.randomSort().slice();
   case "draw": {const result=state.deck.randomRemove(a.count);state.hand.push(...result);return result;}
   case "sample": return state.deck.randomGets(a.count);
   case "choose": return state.deck.randomGet(...a.exclude);
   case "rand": return a.max===null?get.rand(a.min):get.rand(a.min,a.max);
   case "id": {const id=get.id();state.ids.push(id);return id;}
   case "time": return get.time();
   case "utc": return get.utc();
   case "pause": lib.status.dateDelaying=new Date(a.at);return get.time();
   case "unpause": delete lib.status.dateDelaying;lib.status.dateDelayed=a.delayed;return get.time();
   case "create": {if(Object.hasOwn(events,a.name))throw Error("duplicate event name");if(a.parent!==null&&!Object.hasOwn(events,a.parent))throw Error("unknown parent");const e=game.createEvent(a.name,false,a.parent===null?undefined:events[a.parent]);events[a.name]=e;return e.name;}
   case "push": if(!Object.hasOwn(events,a.name))throw Error("unknown event");_status.eventManager.setStatusEvent(events[a.name],true);return _status.eventManager.getStatusEvent().name;
   case "pop": _status.eventManager.popStatusEvent();return _status.eventManager.getStatusEvent()?.name??null;
   case "event-set": if(!Object.hasOwn(events,a.name))throw Error("unknown event");events[a.name].set(a.key,a.value);return a.value;
   default:throw Error("unsupported input "+a.op);
  }
 }
 `);
 return {run,context};
}
const shapes={deck:["cards"],shuffle:[],draw:["count"],sample:["count"],choose:["exclude"],rand:["min","max"],id:[],time:[],utc:[],pause:["at"],unpause:["delayed"],create:["name","parent"],push:["name"],pop:[],"event-set":["name","key","value"]};
const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,80}$/.test(x);
const int=x=>Number.isSafeInteger(x);
function validate(match){
 assert.ok(id(match.matchId)&&Array.isArray(match.inputs)&&match.inputs.length<=10000);assert.deepEqual(Object.keys(match).sort(),["initial","inputs","matchId"]);
 const init=match.initial;assert.ok(init&&["globalId","startTime","delayed"].every(k=>Number.isSafeInteger(init[k]))&&init.globalId>=0&&init.delayed>=0&&Math.abs(init.startTime)<=8640000000000000);assert.deepEqual(Object.keys(init).sort(),["delayed","globalId","startTime"]);
 for(const [i,a] of match.inputs.entries()){assert.equal(a.seq,i);assert.ok(id(a.actor));assert.ok(Object.hasOwn(shapes,a.op));assert.deepEqual(Object.keys(a).sort(),["seq","actor","op",...shapes[a.op]].sort());
  if(a.op==="deck")assert.ok(Array.isArray(a.cards)&&a.cards.length<=10000&&a.cards.every(id)&&new Set(a.cards).size===a.cards.length);
  if(a.op==="choose")assert.ok(Array.isArray(a.exclude)&&a.exclude.every(id));
  if(["draw","sample"].includes(a.op))assert.ok(int(a.count)&&a.count>=0&&a.count<=10000);
  if(a.op==="rand")assert.ok(int(a.min)&&(a.max===null?a.min>0:int(a.max)&&a.min<=a.max));
  if(a.op==="pause")assert.ok(int(a.at)&&Math.abs(a.at)<=8640000000000000);
  if(a.op==="unpause")assert.ok(int(a.delayed)&&a.delayed>=0);
  if(["create","push","event-set"].includes(a.op))assert.ok(id(a.name));
  if(a.op==="create")assert.ok(a.parent===null||id(a.parent));
  if(a.op==="event-set")assert.ok(["choice","amount","target"].includes(a.key),"event field not in bounded fixture");
 }
 stable(match);return match;
}
export async function execute({repo,source=null,match,expected=null,random,clock}){
 validate(match);const native=load(repo,source),identity={schema,upstream:lock.commit,tree:lock.tree,sourceLockSha256:digest(JSON.stringify(lock)),runtime:{node:process.version,v8:process.versions.v8},policy:"record-random-and-clock-reads",match:stable(match)};
 if(expected){requireMatch(identity,expected.identity,"match/source identity mismatch");assert.ok(Array.isArray(expected.entries));assert.equal(expected.digest,digest(encoded({identity:expected.identity,entries:expected.entries})),"tape digest mismatch");}
 else{assert.equal(typeof random,"function");assert.equal(typeof clock,"function");}
 const tape=stream({expected:expected?.entries,random,clock});const rt=await setup(native,tape,match.initial);
 for(const a of match.inputs){
   tape.step(a.seq);tape.put("input",a);
   // Only strict, verified JSON values cross the boundary; no caller JS is accepted.
   const result=rt.run("apply("+encoded(a)+")");tape.put("result",result);
   tape.put("checkpoint",rt.run("snapshot()"));
 }
 tape.finish();const entries=stable(tape.entries);return {identity,entries,digest:digest(encoded({identity,entries})),scope:"pinned-native-function-boundary-only",fullMatchAccepted:false};
}
