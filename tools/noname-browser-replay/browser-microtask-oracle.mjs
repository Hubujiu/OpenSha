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
 const allowed=site=>/^\/noname\/ui\/create\/index\.js:1558:\d+$/.test(site)||/^\/micro-probe\.mjs:\d+:\d+$/.test(site);
 // One function/callsite per pass. Only synthetic outer fixture callbacks besides actual source callback.
 async function run(expected,negative=false){
  const trace=[],creator=new Create();
  const replay=await installReplay(identity,expected,{controlledTimers:true,allowMicrotasks:allowed});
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
 let recorded=null,again=null;
 for(let i=0;i<2;i++){const value=await run(i?recorded.receipt:null);if(i)again=value;else recorded=value;}
 equal(recorded.receipt,again.receipt,"same actual native tape");
 equal(recorded.trace,again.trace,"native trace order");
 const schedules=recorded.receipt.entries.filter(e=>e.kind==="host-microtask-schedule");
 const fires=recorded.receipt.entries.filter(e=>e.kind==="host-microtask-fire");
 const source=schedules.filter(e=>e.value.source.site.includes("/noname/ui/create/index.js:1558:"));
 equal(source.length,1,"source cache should schedule once across two actual dialogs");
 equal(schedules.length,4,"four actual callbacks (one source, three fixture)");
 equal(fires.map(e=>e.value.token),[1,2,3,4],"native FIFO including nested");
 // Malformed replay tapes are re-signed to test semantics, not merely digest checks.
 async function resign(receipt){const copy=JSON.parse(JSON.stringify(receipt));copy.digest=await sha256(JSON.stringify({identity:copy.identity,entries:copy.entries}));return copy;}
 const negatives=[];
 for(const type of ["wrong-site","wrong-order","extra-schedule","duplicate-fire"]){
  const bad=JSON.parse(JSON.stringify(recorded.receipt));
  if(type==="wrong-site")bad.entries[source[0].ordinal].value.source.site="/unknown:1:1";
  if(type==="wrong-order"){const first=bad.entries.find(e=>e.kind==="host-microtask-fire");first.value.token=999;}
  if(type==="extra-schedule"){bad.entries.splice(source[0].ordinal,0,{...bad.entries[source[0].ordinal]});bad.entries.forEach((e,i)=>e.ordinal=i);}
  if(type==="duplicate-fire"){const i=bad.entries.findIndex(e=>e.kind==="host-microtask-fire");bad.entries.splice(i+1,0,{...bad.entries[i]});bad.entries.forEach((e,i)=>e.ordinal=i);}
  // Observe actual current native scheduling failure; no replay callback may be synthesized from tape.
  const probe=await resign(bad);
  // Asynchronous faults must be captured via the browser error boundary; don't continue source after a failed delivery.
  // Test harness receives error and watchdog via native raw timer, not patched scheduler.
  let err=null;
  const previous=window.onerror;window.onerror=(m)=>{err=String(m);return true};
  try{
    const result=await run(probe,true).then(()=>({ok:true}),e=>({error:String(e)}));
    check(result.error&&!result.error.includes("missing native completion"),"tampered microtask tape accepted or no actual fault "+type);negatives.push({type,error:String(result.error)});
  }finally{window.onerror=previous;}
 }
 emit("NATIVE_MICROTASK_OK",{sourceSite:source[0].value.source.site,schedules:schedules.length,fires:fires.length,recorded:recorded.trace,pre:recorded.pre,post:recorded.post,recordTransport:recorded.transport,replayTransport:again.transport,tapeDigest:recorded.receipt.digest,negative:negatives,completeApp:false});
}catch(e){emit("NATIVE_MICROTASK_FAIL",{error:String(e),stack:String(e.stack)})}
