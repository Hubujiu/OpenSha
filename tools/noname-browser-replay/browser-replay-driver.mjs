// SPDX-License-Identifier: GPL-3.0-only
import {installReplay,sha256} from "./browser-replay-adapter.mjs";
const pre=()=>document.querySelector("pre#result");
const emit=(kind,data)=>{const e=document.createElement("pre");e.id="result";e.textContent=kind+" "+JSON.stringify(data);document.body.replaceChildren(e);};
let replay=null;
function reportFault(error){const message=replay?.firstFault()??String(error?.message??error);const detail=replay?.faultDetails();const pending=replay?.pendingTimers().map(t=>({api:t.api,token:t.token,handle:t.handle,occurrence:t.occurrence,site:t.source.site}));replay?.restore();delete globalThis.__nativeReplay;emit("BROWSER_REPLAY_FAIL",{error:message,ordinal:detail?.ordinal??null,pending:pending??[]});}
window.addEventListener("error",e=>{if(replay?.firstFault())reportFault(e.error??e.message);});
window.addEventListener("unhandledrejection",e=>{if(replay?.firstFault())reportFault(e.reason);});
try{
 const params=new URLSearchParams(location.search),mode=params.get("mode")??"record",file=params.get("tape")??"replay-tape.json",bounded=params.get("bounded")==="1";
 if(!["record","replay"].includes(mode)||!/^replay-[a-z-]+\.json$/.test(file))throw Error("invalid driver mode/tape");
 const expected=mode==="replay"?await fetch("./"+file).then(r=>{if(!r.ok)throw Error("tape unavailable");return r.json();}):null;
 const intervalText=await fetch("./native-interval-lock.json").then(r=>{if(!r.ok)throw Error("interval source lock unavailable");return r.text();});
 const lockText=await fetch("./replay-source-lock.json").then(r=>{if(!r.ok)throw Error("source lock unavailable");return r.text();});
 const identity={schema:"opensha-noname-controlled-interval-replay/1",upstream:"8bacf20aa4be118c50b573678a53b12bf7e34280",tree:"295b698d6407be077fbb1d3b25c6d5237e4f1490",fixtureBase:"16a30a451582c39547059d76393de404d2eead57",replayBase:"5e57fa4dc492b495b194b9d11e3e45d4a2548116",prefixBoundary:bounded?"fixture-native-root-finished":null,intervalLockSha256:await sha256(intervalText),sourceLockSha256:await sha256(lockText),script:["phase-before-source","recheck-and-index-cancel","source-fallback","native-rng-clock-choice","native-onfree-host-timers","native-arena-interval-slices"],intervalBudget:params.get("overflow")==="1"?1:64,seed:20261228,browser:navigator.userAgent,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone};
 let state=identity.seed>>>0,calls=0;
 Math.random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;calls++;return state/4294967296;};
 replay=await installReplay(identity,expected,{controlledTimers:true,verifyRandomProvider:true,allowIntervals:true,maxIntervalOccurrences:identity.intervalBudget,boundedBoundary:bounded});
 globalThis.__nativeReplay={mark:replay.mark,mutateInput:params.get("mutate")==="1",unsupported:params.get("unsupported")==="1",controlledTimers:true,intervals:true,earlyIntervalClear:params.get("early-clear")==="1",leaveIntervalPending:params.get("leave-pending")==="1"||bounded,bounded,earlyBoundary:params.get("early-boundary")==="1",captureBoundary:replay.captureBoundary};
 // The original scheduler fixture imports actual source modules only after instrumentation.
 await import("./browser-oracle.mjs");
 const raw=pre()?.textContent??"";
 if(!raw.startsWith("NATIVE_BROWSER_SCHEDULER_OK "))throw Error(replay.firstFault()??raw.slice(0,1000));
 const payload=JSON.parse(raw.slice("NATIVE_BROWSER_SCHEDULER_OK ".length));
 if(!bounded)replay.mark("final-trace",payload);
 const receipt=bounded?await replay.finishBounded():await replay.finish();delete globalThis.__nativeReplay;
 emit("BROWSER_REPLAY_OK",{receipt,actual:payload.actual,dynamic:payload.dynamic,timerProbe:payload.timerProbe,intervalProbe:payload.intervalProbe,transport:replay.transport(),seedState:{state,calls},fullApplicationBootstrap:false});
}catch(e){
 reportFault(e);
}
