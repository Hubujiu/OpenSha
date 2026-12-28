// SPDX-License-Identifier: GPL-3.0-only
import {installReplay,sha256} from "./browser-replay-adapter.mjs";
let replay=null;
const emit=(kind,data)=>{const e=document.createElement("pre");e.id="result";e.textContent=kind+" "+JSON.stringify(data);document.body.replaceChildren(e);};
function failure(error){const message=replay?.firstFault()??String(error?.message??error);const ordinal=replay?.faultDetails()?.ordinal??null;const pending=replay?.pendingTimers()??[];replay?.restore();emit("SOURCE_POLICY_FAIL",{error:message,ordinal,pending:pending.map(t=>({token:t.token,handle:t.handle,site:t.source.site}))});}
window.addEventListener("error",e=>{if(replay?.firstFault())failure(e.error??e.message);});
window.addEventListener("unhandledrejection",e=>{if(replay?.firstFault())failure(e.reason);});
async function read(file){const r=await fetch(file);if(!r.ok)throw Error("missing fixture artifact");return r;}
const hashBytes=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),b=>b.toString(16).padStart(2,"0")).join("");
try{
 const q=new URLSearchParams(location.search),mode=q.get("mode")??"record",variant=q.get("variant")??"valid",tapeFile=q.get("tape")??"policy-tape.json";
 if(!["record","replay"].includes(mode)||!/^policy-[a-z-]+\.json$/.test(tapeFile))throw Error("invalid fixture mode/tape path");
 const expected=mode==="replay"?await (await read("./"+tapeFile)).json():null;
 const policyText=await (await read("./resolver-policy.json")).text(),locked=JSON.parse(policyText),selected=structuredClone(locked);
 if(locked.mode!=="source-expression-fixture"||locked.generated.path!=="/native-generated-resolver.js")throw Error("unexpected non-fixture policy");
 const actualSha=await hashBytes(await (await read(locked.generated.path)).arrayBuffer());
 if(variant==="wrong-artifact")selected.generated.sha256="0".repeat(64);
 if(actualSha!==selected.generated.sha256)throw Error("actual generated artifact digest mismatch");
 if(variant==="wrong-range")selected.source.range.startLine++;
 if(variant==="wrong-blob")selected.source.blob="0".repeat(40);
 if(variant==="wrong-site")selected.generated.site="/native-generated-resolver.js:1:1";
 const policyDigest=await sha256(policyText);
 const identity={schema:"opensha-noname-source-bound-resolver-fixture/1",sourcePin:locked.upstream,policyDigest,generatedSha256:actualSha,script:"one-direct-native-source-resolver",browser:navigator.userAgent,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone};
 const explicitPolicy=variant==="default-disabled"?null:{policy:selected,policyDigest,verifiedArtifactSha:actualSha,explicitSourceAdmission:true,authorizeProduction:false};
 replay=await installReplay(identity,expected,{controlledTimers:true,nativeResolverPolicy:explicitPolicy});
 if(variant==="unknown-site")await new Promise(resolve=>setTimeout(resolve,500));
 if(variant==="unknown-native")setTimeout(Math.abs,500);
 const module=await import(locked.generated.path);
 const before=Date.now();replay.mark("resolver-fixture-before",{before,site:locked.generated.site});
 const result=await module.sourceLayoutDelay();
 const after=Date.now(),actual={resolvedUndefined:result===undefined,before,after};
 if(result!==undefined)throw Error("actual Promise resolution differs");
 replay.mark("resolver-fixture-after",actual);
 const receipt=await replay.finish();
 emit("SOURCE_POLICY_OK",{receipt,actual,transport:replay.transport(),fullLayoutAccepted:false,fullApp:false,productionAccepted:false});
}catch(e){failure(e);}
