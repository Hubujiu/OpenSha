import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {certify,authorize} from "../engine/kernel.ts";
import {baiyiKey} from "../engine/abilities/baiyi.ts";
import {negativeReplays} from "./negative-replays.mjs";
import {baiyiTurnLedger} from "./baiyi-turn-ledger.mjs";
const root=fileURLToPath(new URL("../",import.meta.url)),work=resolve(root,".nsh/verify"),proof=!process.argv.includes("--host"),start=Date.now();
const runner=resolve(root,"formal/.lake/build/bin",process.platform==="win32"?"rules.exe":"rules");
mkdirSync(work,{recursive:true});
const original=JSON.parse(readFileSync(resolve(root,"docs/tasks/baiyi-nonlord-host-receipt.json"),"utf8"));
const independent=JSON.parse(readFileSync(resolve(root,"docs/tasks/baiyi-nonlord-actor-receipt.json"),"utf8"));
const cross=JSON.parse(readFileSync(resolve(root,"docs/tasks/baiyi-cross-anchor-mandatory.json"),"utf8"));
function actualSearch(flags,expected){
 const raw=execFileSync(process.execPath,["--experimental-strip-types","tools/probe-baiyi-nonlord.mjs","--capture",...flags],{cwd:root,encoding:"utf8",timeout:120000});
 const summary=JSON.parse(raw.split("\n").find(l=>l.startsWith("baiyi-summary ")).slice("baiyi-summary ".length));
 assert.deepEqual(summary.results,expected,"exact real Baiyi traces or observed receipts changed");
 console.log(raw.trim());return summary.results;
}
assert.deepEqual(original.results,independent.ordinary.results);
const rows=[...new Map([...actualSearch([],original.results),...actualSearch(["--nonlord-only"],independent.nonLord.results),...actualSearch(["--cross-seed-14"],[cross.row])].map(r=>[r.seed,r])).values()];
assert.deepEqual(rows.map(r=>r.seed),[0,1,6,14]);
const traces=[],batch=proof?negativeReplays(runner,"identity"):null,labels=[];
for(const r of rows){
 const path=resolve(work,"baiyi-"+r.seed+".trace.ndjson"),t=JSON.parse(readFileSync(path,"utf8"));traces.push(t);
 if(r.seed===14){
  const l=baiyiTurnLedger(t,r);assert.ok(l);
  assert.deepEqual({swap:l.swap,wrap:l.wrap,targets:l.targets,roundOrdinary:l.roundOrdinary},cross.clock);
  assert.ok(l.targets.some(q=>q.repeatsOrdinary&&q.extraStarts.length===0));
  assert.ok(l.targets.some(q=>q.skipsOrdinaryAtLiveWrap&&q.extraStarts.length===0));
  console.log("baiyi-cross-anchor "+JSON.stringify({seed:r.seed,ordinary:l.roundOrdinary,targets:l.targets,wrap:l.wrap}));
 }
 if(proof)execFileSync(runner,["verify",path],{stdio:"inherit",timeout:120000});
}
function reject(label,predicate,mutate,actionOnly=false){
 for(const tr of traces){let s=tr.initial;
  for(let i=0;i<tr.moves.length;i++){
   const e=tr.moves[i],w=predicate(e,s);
   if(w){
    const clone=structuredClone(e);mutate(clone,s,w);
    assert.throws(()=>actionOnly?authorize(s,clone.action):certify(s,clone.next,clone.action),undefined,label+" host accepted");
    if(batch)batch.add(label,{initial:tr.initial,moves:[...tr.moves.slice(0,i),clone]},s.revision);
    labels.push(label);return;
   }
   s=e.next;
  }
 }
 throw Error("No actual source for "+label);
}
const sView=s=>s.pilot.baiyi,p=s=>s.people[s.actor],jinglue="msgs-2211-classic";
const sameHero=s=>p(s)?.general===jinglue&&s.prompt===3&&p(s).life===0;
const activate=e=>{e.action={...e.action,kind:1,name:baiyiKey,choice:0,targets:[],costs:[]};};
const open=(e,s)=>e.next.pilot.baiyi.stage==="first"&&!sView(s).stage;
const choice=(e,s)=>sView(s).stage==="first"&&e.next.pilot.baiyi.stage==="second";
const cancel=(e,s)=>!!sView(s).stage&&e.action.kind===0&&e.action.choice===sView(s).menu.length;
const swapped=(e,s)=>!sView(s).spent&&e.next.pilot.baiyi.spent;
const spent=(e,s)=>sView(s).spent&&e.next.pilot.baiyi.spent;
reject("full health activation",(e,s)=>sameHero(s)&&p(s).hp===p(s).cap&&!sView(s).spent,activate,true);
reject("limited skill invoked again while wounded",(e,s)=>sameHero(s)&&p(s).hp<p(s).cap&&sView(s).spent,activate,true);
reject("missing explicit dynamic scope after menu open",open,e=>{delete e.next.pilot.baiyi;});
reject("self in first target menu",open,(e,s)=>{e.next.pilot.baiyi.menu[0]=s.actor;});
reject("moving-lord unverified target offered",(e,s)=>open(e,s)&&s.actor!==s.first,(e,s)=>{e.next.pilot.baiyi.menu[0]=s.first;});
reject("first target offered again in second menu",choice,e=>{e.next.pilot.baiyi.menu[0]=e.next.pilot.baiyi.first-1;});
reject("cancel consumes limited skill",cancel,e=>{e.next.pilot.baiyi.spent=true;});
reject("cancel illicitly swaps participants",cancel,e=>{e.next.pilot.baiyi.spent=true;e.next.seatRing=[0,2,1,3,4];e.next.ticks=[{kind:5,value:18}];});
reject("no committed ring change after second selection",swapped,(e,s)=>{e.next.seatRing=s.seatRing.slice();});
reject("missing swap tick despite changed positions",swapped,e=>{e.next.ticks=[];});
reject("swap tick targets moving lord outside trial",swapped,(e,s)=>{const a=Math.floor(e.next.ticks[0].value/16);e.next.ticks[0].value=a*16+s.first;});
reject("swap tick same role twice",swapped,e=>{const a=Math.floor(e.next.ticks[0].value/16);e.next.ticks[0].value=a*16+a;});
reject("swap alters immutable identity",swapped,(e,s)=>{let a=s.actor,b=Math.floor(e.next.ticks[0].value/16);[e.next.people[a].role,e.next.people[b].role]=[e.next.people[b].role,e.next.people[a].role];});
reject("swap starts a fictitious turn",swapped,e=>{e.next.turn++;});
reject("swap advances a fictitious round",swapped,e=>{e.next.round++;});
reject("refund spent entitlement",spent,e=>{e.next.pilot.baiyi.spent=false;});
reject("second ring change after spent entitlement",spent,e=>{e.next.seatRing=[0,1,2,3,4];});
if(batch)assert.equal(batch.finish(),labels.length);

// Genuine dynamic opening with both scope and physical identity ring explicit.
const prefix={initial:structuredClone(traces[0].initial),moves:[]};
const invoke=(name,t)=>{
 const path=resolve(work,"baiyi-open-"+name+".ndjson");writeFileSync(path,JSON.stringify(t)+"\n");
 return spawnSync(runner,["prefix",path],{encoding:"utf8",timeout:30000,windowsHide:true});
};
let scopeControls=0,decoderControls=0;
if(proof){
 for(const [name,mutate,expect] of [["exact",()=>{},null],["foreign-ring",t=>{t.initial.seatRing=[0,2,1,4,3];},/invalid isolated non-lord Baiyi opening/],["unset-jinglue-scope",t=>{t.initial.pilot.jinglue.selfTrial=false;},/invalid isolated non-lord Baiyi opening/],["pre-spent",t=>{t.initial.pilot.baiyi.spent=true;},/invalid pilot initial projection/]]){
  const t=structuredClone(prefix);mutate(t);const r=invoke(name,t);
  if(expect){assert.equal(r.status,1,r.stderr||r.signal);assert.match(r.stderr,expect);}
  else {assert.equal(r.status,0,r.stderr||r.signal);assert.match(r.stdout,/Lean accepted 1 game prefix, 0 submitted moves/);}
  console.log("baiyi-scope-control "+JSON.stringify({name,status:r.status,stdout:r.stdout.trim(),stderr:r.stderr.trim()}));scopeControls++;
 }
 for(const [name,value] of [["null",null],["scalar","bad"],["bad-spent",{spent:"false",stage:"",first:0,menu:[]}],["missing-menu",{spent:false,stage:"",first:0}]]){
  const t=structuredClone(prefix);t.initial.pilot.baiyi=value;const r=invoke(name,t);
  assert.equal(r.status,1,r.stderr||r.signal);assert.ok(r.stderr&&!r.stderr.includes("invalid initial frame")&&!r.stderr.includes("invalid isolated non-lord Baiyi")&&!r.stderr.includes("rejected after revision"),r.stderr);
  decoderControls++;
 }
}
console.log(JSON.stringify({baiyiVerification:proof,elapsedMs:Date.now()-start,games:traces.length,steps:traces.reduce((n,t)=>n+t.moves.length,0),negatives:labels,scopeControls,decoderControls}));
