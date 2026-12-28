// SPDX-License-Identifier: GPL-3.0-only
import {installReplay,sha256} from "./browser-replay-adapter.mjs";
const pre=()=>document.querySelector("pre#result");
const emit=(kind,data)=>{const e=document.createElement("pre");e.id="result";e.textContent=kind+" "+JSON.stringify(data);document.body.replaceChildren(e);};
let replay=null;
try{
 const params=new URLSearchParams(location.search),mode=params.get("mode")??"record",file=params.get("tape")??"replay-tape.json";
 if(!["record","replay"].includes(mode)||!/^replay-[a-z-]+\.json$/.test(file))throw Error("invalid driver mode/tape");
 const expected=mode==="replay"?await fetch("./"+file).then(r=>{if(!r.ok)throw Error("tape unavailable");return r.json();}):null;
 const lockText=await fetch("./replay-source-lock.json").then(r=>{if(!r.ok)throw Error("source lock unavailable");return r.text();});
 const identity={schema:"opensha-noname-browser-replay/1",upstream:"8bacf20aa4be118c50b573678a53b12bf7e34280",tree:"295b698d6407be077fbb1d3b25c6d5237e4f1490",fixtureBase:"16a30a451582c39547059d76393de404d2eead57",sourceLockSha256:await sha256(lockText),script:["phase-before-source","recheck-and-index-cancel","source-fallback","native-rng-clock-choice"],browser:navigator.userAgent,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone};
 replay=await installReplay(identity,expected);
 globalThis.__nativeReplay={mark:replay.mark,mutateInput:params.get("mutate")==="1"};
 // The original scheduler fixture imports actual source modules only after instrumentation.
 await import("./browser-oracle.mjs");
 const raw=pre()?.textContent??"";
 if(!raw.startsWith("NATIVE_BROWSER_SCHEDULER_OK "))throw Error(replay.firstFault()??raw.slice(0,1000));
 const payload=JSON.parse(raw.slice("NATIVE_BROWSER_SCHEDULER_OK ".length));
 replay.mark("final-trace",payload);
 const receipt=await replay.finish();delete globalThis.__nativeReplay;
 emit("BROWSER_REPLAY_OK",{receipt,actual:payload.actual,dynamic:payload.dynamic,fullApplicationBootstrap:false});
}catch(e){
 const error=replay?.firstFault()??String(e.message??e);replay?.restore();delete globalThis.__nativeReplay;
 emit("BROWSER_REPLAY_FAIL",{error});
}
