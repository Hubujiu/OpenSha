// SPDX-License-Identifier: GPL-3.0-only
import {installReplay,sha256} from "./browser-replay-adapter.mjs";
const check=(x,m)=>{if(!x)throw Error(m)};
const equal=(a,b,m)=>check(JSON.stringify(a)===JSON.stringify(b),m+" "+JSON.stringify(a)+" vs "+JSON.stringify(b));
const emit=(kind,value)=>{const pre=document.createElement("pre");pre.id="result";pre.textContent=kind+" "+JSON.stringify(value);document.body.replaceChildren(pre);};
try{
 const core=await import("./noname.js");
 const {Create}=await import("./noname/ui/create/index.js");
 const {Dialog}=await import("./noname/library/element/dialog.js");
 await import("./noname/init/polyfill.ts");
 const {lib,ui}=core;
 lib.config={...lib.config,mode:"identity",ignore_error:false,debug:false,dev:false,touchscreen:false,autoskilllist:[],skin:{},intro:"",buttoncharacter_style:"simple",banned:[],characters:[],all:{characters:[]},showMax_character_number:"0",filternode_button:false};
 core.setStatus();core.setGame();const {game,_status}=core;_status.mode="normal";
 lib.characterPack={};lib.characterReplace={};lib.characterDialogGroup={};lib.characterFilter={};
 lib.hookmap={};lib.hook={globalskill:{}};
 function char(name,skill){const c=["male","wei",4,[skill],[]];c.skills=[skill];lib.character[name]=c;lib.translate[name]=name;}
 char("fixture_alpha","fixture_a");char("fixture_beta","fixture_b");
 lib.skill.fixture_a={};lib.skill.fixture_b={};lib.translate.fixture_a="UniqueDescriptionAlpha";lib.translate.fixture_b="UniqueDescriptionBeta";
 const identity={schema:"opensha/microtask-native-probe/1",upstream:"8bacf20aa4be118c50b573678a53b12bf7e34280",case:"actual-character-dialog-cache"};
 const nativeQueue=globalThis.queueMicrotask.bind(globalThis);
 const order=[];
 const rawSet=globalThis.setTimeout.bind(globalThis);
 const allowed=site=>site==="/noname/ui/create/index.js:1558:4"||/^\/micro-probe\.mjs:\d+:\d+$/.test(site);
 // One function/callsite per pass. Only synthetic outer fixture callbacks besides actual source callback.
 async function run(expected,negative=false,type=null){
  const trace=[],creator=new Create();
  const replay=await installReplay(identity,expected,{controlledTimers:true,allowMicrotasks:site=>allowed(site)&&!(type==="unknown-live-site"&&site==="/noname/ui/create/index.js:1558:4")});
  const search=(d)=>{const input=d.querySelector(".searcher input");check(input,"real dialog search unavailable");input.value="UniqueDescriptionAlpha";input.onkeydown({key:"Enter",stopPropagation(){}});return d.buttons.filter(b=>!b.classList.contains("nodisplay")).map(b=>b.link);};
  try{
   queueMicrotask(()=>trace.push("micro-first"));
   Promise.resolve().then(()=>trace.push("promise-before-source"));
   const d=creator.characterDialog("expandall");
   check(d instanceof Dialog,"actual source Create.characterDialog did not complete");
   const pre=search(d);trace.push("source-return");
   const d2=creator.characterDialog("expandall");check(d2 instanceof Dialog,"second source dialog incomplete");
   Promise.resolve().then(()=>trace.push("promise-after-source"));
   queueMicrotask(()=>{trace.push("micro-after");queueMicrotask(()=>trace.push("micro-nested"));});
   const timer=new Promise(resolve=>setTimeout(()=>{trace.push("timer");resolve()},0));
   // The actual native queue determines ordering relative to Promise continuations and host timer delivery.
   if(negative){await Promise.race([timer,new Promise((_,reject)=>rawSet(()=>reject(Error(replay.firstFault()??"missing native completion")),25))]);}else await timer;
   const post=search(d);
   equal(pre,[],"cache used before actual source microtask");
   equal(post,["fixture_alpha"],"actual source skill-cache search after microtask");
   equal(trace,["source-return","micro-first","promise-before-source","promise-after-source","micro-after","micro-nested","timer"],"actual browser task/microtask order");
   equal(replay.pendingMicrotasks(),[],"pending source callback remained");
   const receipt=await replay.finish();
   return {receipt,trace,pre,post,transport:replay.transport()};
  }catch(e){replay.restore();throw e;}
 }
 let recorded=null,again=null,schedules=[],fires=[],source=[],negatives=[];
 async function resign(receipt){const copy=JSON.parse(JSON.stringify(receipt));copy.digest=await sha256(JSON.stringify({identity:copy.identity,entries:copy.entries}));return copy;}
 for(const type of ["record","replay","wrong-site","wrong-order","extra-schedule","duplicate-fire","callback-drift","unknown-live-site"]){
  const negative=!["record","replay"].includes(type);
  let expected=type==="record"?null:recorded.receipt;
  if(negative){
   const bad=JSON.parse(JSON.stringify(expected));
   if(type==="wrong-site")bad.entries[source[0].ordinal].value.source.site="/unknown:1:1";
   if(type==="callback-drift")bad.entries[source[0].ordinal].value.callback.text+=" ";
   if(type==="wrong-order"){const first=bad.entries.find(e=>e.kind==="host-microtask-fire");first.value.token=999;}
   if(type==="extra-schedule"){bad.entries.splice(source[0].ordinal,0,{...bad.entries[source[0].ordinal]});bad.entries.forEach((e,i)=>e.ordinal=i);}
   if(type==="duplicate-fire"){const i=bad.entries.findIndex(e=>e.kind==="host-microtask-fire");bad.entries.splice(i+1,0,{...bad.entries[i]});bad.entries.forEach((e,i)=>e.ordinal=i);}
   expected=await resign(bad);
  }
  const previous=window.onerror;window.onerror=()=>true;
  let value,error;
  try{value=await run(expected,negative,type);}catch(e){error=String(e)}finally{window.onerror=previous;}
  if(negative){
   check(error&&/microtask|host-microtask/.test(error)&&!error.includes("missing native completion"),"wrong fault "+type+" "+error);
   negatives.push({type,error});continue;
  }
  check(!error,"actual record/replay failed "+error);
  if(type==="record"){
   recorded=value;schedules=recorded.receipt.entries.filter(e=>e.kind==="host-microtask-schedule");
   fires=recorded.receipt.entries.filter(e=>e.kind==="host-microtask-fire");
   source=schedules.filter(e=>e.value.source.site.includes("/noname/ui/create/index.js:1558:"));
   equal(source.length,1,"source cache should schedule once across two actual dialogs");
   equal(schedules.length,4,"four actual callbacks (one source, three fixture)");
   equal(fires.map(e=>e.value.token),[1,2,3,4],"native FIFO including nested");
  }else{
   again=value;equal(recorded.receipt,again.receipt,"same actual native tape");
   equal(recorded.trace,again.trace,"native trace order");
  }
 }
 emit("NATIVE_MICROTASK_OK",{sourceSite:source[0].value.source.site,schedules:schedules.length,fires:fires.length,recorded:recorded.trace,pre:recorded.pre,post:recorded.post,recordTransport:recorded.transport,replayTransport:again.transport,tapeDigest:recorded.receipt.digest,negative:negatives,completeApp:false});
}catch(e){emit("NATIVE_MICROTASK_FAIL",{error:String(e),stack:String(e.stack)})}
