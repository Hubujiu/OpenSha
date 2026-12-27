// Read-only diagnostic: replay exact accepted host save+trace prefixes.
import {run} from "./probe-jinglue.mjs";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
const root=fileURLToPath(new URL("../",import.meta.url)),work=resolve(root,".nsh/verify");
const runner=resolve(root,"formal/.lake/build/bin",process.platform==="win32"?"rules.exe":"rules");
mkdirSync(work,{recursive:true});
const result=run(0,"discard",true,true),trace=result.trace,file=resolve(work,"jinglue-self-diagnostic.ndjson");
const check=(n)=>{
 const t={initial:trace.initial,moves:trace.moves.slice(0,n)};
 writeFileSync(file,JSON.stringify(t)+"\n");
 const r=spawnSync(runner,["prefix",file],{encoding:"utf8",windowsHide:true,timeout:30000});
 if(r.error)throw r.error;
 console.log("prefix "+JSON.stringify({n,status:r.status,stdout:r.stdout.trim(),stderr:r.stderr.trim()}));
 return r.status===0;
};
console.log("exact "+JSON.stringify({steps:result.steps,saveSHA:result.saveSHA,traceSHA:result.traceSHA,selfTrial:trace.initial.pilot.jinglue?.selfTrial,people:trace.initial.people.length,bookRules:trace.initial.book.length,initialPilot:trace.initial.pilot}));
const start=check(0),end=check(trace.moves.length);
if(start&&!end){let lo=0,hi=trace.moves.length;
 while(hi-lo>1){const mid=Math.floor((lo+hi)/2);if(check(mid))lo=mid;else hi=mid;}
 const before=hi<2?trace.initial:trace.moves[hi-2].next,entry=trace.moves[hi-1];
 console.log("boundary "+JSON.stringify({lastPass:lo,firstFail:hi,beforeRevision:before.revision,action:entry.action,beforePilot:before.pilot,nextPilot:entry.next.pilot,beforePrompt:before.prompt,nextPrompt:entry.next.prompt}));
}
if(!start)console.log("prefix zero already rejects; before any action");
