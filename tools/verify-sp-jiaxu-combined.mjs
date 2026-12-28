import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {certify,checkOpening,project} from "../engine/kernel.ts";
import {newMatch} from "../engine/index.ts";
import {yongdiTrial} from "../standard/yongdi-pilot.ts";
import {negativeReplays} from "./negative-replays.mjs";
const root=fileURLToPath(new URL("../",import.meta.url)),work=resolve(root,".nsh/verify"),proof=!process.argv.includes("--host"),started=Date.now(),runner=resolve(root,"formal/.lake/build/bin",process.platform==="win32"?"rules.exe":"rules");
mkdirSync(work,{recursive:true});
const expected=JSON.parse(readFileSync(resolve(root,"docs/tasks/sp-jiaxu-combined-host-receipt.json"),"utf8"));
const out=execFileSync(process.execPath,["--experimental-strip-types","tools/probe-sp-jiaxu-combined.mjs","--fixed","--capture"],{cwd:root,encoding:"utf8",timeout:120000});
const rows=out.split("\n").filter(l=>l.startsWith("sp-combined-fixed ")).map(l=>JSON.parse(l.slice("sp-combined-fixed ".length)));
assert.deepEqual(rows,expected.rows,"exact two actual combined orderings changed");console.log(out.trim());
assert.equal(rows.length,2);
assert.ok(rows[0].comparison.rev<rows[0].grant.rev&&rows[0].grant.jianshuDone&&rows[0].comparison.grant.length===0);
assert.ok(rows[1].grant.rev<rows[1].comparison.rev&&!rows[1].grant.jianshuDone&&rows[1].comparison.grant.length===3);
const traces=rows.map(r=>{
 const path=resolve(work,"sp-combined-"+r.seed+"-"+r.strategy+".trace.ndjson");
 if(proof)execFileSync(runner,["verify",path],{stdio:"inherit",timeout:120000});
 const t=JSON.parse(readFileSync(path,"utf8"));
 const before=n=>n===0?t.initial:t.moves[n-1].next;
 const grant=t.moves[r.grant.rev],prev=before(r.grant.rev);
 assert.equal(prev.pilot.yongdi.menu[0],r.grant.recipient);
 assert.ok(prev.people[r.grant.issuer].changes.some(x=>x.kind===0&&x.amount>0));
 assert.equal(grant.next.people[r.grant.recipient].cap,prev.people[r.grant.recipient].cap+1);
 assert.equal(grant.next.people[r.grant.recipient].hp,prev.people[r.grant.recipient].hp);
 assert.deepEqual(grant.next.pilot.jianshu,prev.pilot.jianshu);
 const compare=t.moves[r.comparison.rev],prior=before(r.comparison.rev);
 assert.equal(prior.pilot.jianshu.stage,"second");assert.deepEqual(compare.next.pilot.yongdi,prior.pilot.yongdi);
 const call=r.calls[0],answer=r.assisted.find(x=>x.rev===call.rev+1);
 assert.ok(answer);const callEntry=t.moves[call.rev],reply=t.moves[answer.rev];
 assert.equal(callEntry.action.kind,1);assert.equal(callEntry.action.name,"护驾");
 assert.equal(reply.action.kind,6);assert.equal(reply.action.actor,answer.assistant);assert.deepEqual(reply.action.costs,[answer.card]);
 assert.ok(r.counter.length&&r.ordinary.length&&r.delayed.length&&r.fork&&r.privacy===2);
 assert.ok(r.counter.every(x=>x.jDone&&x.granted));assert.ok(r.ordinary.every(x=>x.jDone&&x.granted));
 return t;
});
const batch=proof?negativeReplays(runner,"identity"):null,labels=[];
function reject(label,predicate,mutate){
 for(const tr of traces){let s=tr.initial;
  for(let i=0;i<tr.moves.length;i++){
   const e=tr.moves[i],w=predicate(e,s);
   if(w){const clone=structuredClone(e);mutate(clone,s,w);
    assert.throws(()=>certify(s,clone.next,clone.action),undefined,label+" host accepted");
    if(batch)batch.add(label,{initial:tr.initial,moves:[...tr.moves.slice(0,i),clone]},s.revision);
    labels.push(label);return;}
   s=e.next;
  }
 }
 throw Error("No genuine source for "+label);
}
const issued=(e,s)=>e.next.pilot.zhenlue.created.find(x=>x.locked);
const postBoth=(e,s)=>s.pilot.yongdi.grant.length&&s.pilot.jianshu.receipt?.phase==="done"&&issued(e,s);
const grant=(e,s)=>!s.pilot.yongdi.grant.length&&e.next.pilot.yongdi.grant.length;
const first=(e,s)=>s.pilot.jianshu.stage==="first"&&s.pilot.yongdi.grant.length;
const comparison=(e,s)=>s.pilot.jianshu.receipt?.second===0&&e.next.pilot.jianshu.receipt?.second&&s.pilot.yongdi.grant.length;
reject("remove explicit combination while first real gift persists",(e,s)=>s.pilot.jianshu.receipt,e=>{delete e.next.pilot.spCombined;});
reject("toggle combination off during actual grant",grant,e=>{e.next.pilot.spCombined=false;});
for(const key of ["yongdi","jianshu","zhenlue"])reject("remove active "+key+" from real combined protected use",postBoth,e=>{delete e.next.pilot[key];});
reject("rewrite independent grant during actual protected card use",postBoth,e=>{e.next.pilot.yongdi.grant[2]++;});
reject("refund spent private comparison during actual protected use",postBoth,e=>{e.next.pilot.jianshu.receipt=null;});
reject("change already committed private comparison winner during protected use",postBoth,e=>{const r=e.next.pilot.jianshu.receipt;r.winner=r.winner?0:r.left+1;});
reject("erase protected paid ordinary lock after real private and grant",postBoth,e=>{e.next.pilot.zhenlue.created.find(x=>x.locked).locked=false;});
reject("claim same private gift as a protected ordinary origin",first,(e,s)=>{const r=s.pilot.jianshu.receipt;e.next.pilot.zhenlue.created=[{card:r.gift,actor:r.actor,name:"决斗",family:1,stamp:e.next.revision,locked:true}];});
reject("change grant while sealed private first selection settles",first,e=>{e.next.pilot.yongdi.grant[2]++;});
reject("change grant recipient during actual second private comparison",comparison,e=>{e.next.pilot.yongdi.grant[1]=e.next.pilot.yongdi.grant[0];});
reject("actual damage grant falsely grows the issuer",grant,(e,s)=>{const [issuer,recipient]=e.next.pilot.yongdi.grant;e.next.people[recipient].cap--;e.next.people[recipient].changes=[];e.next.people[issuer].cap++;e.next.people[issuer].changes.push({kind:5,amount:1});});
reject("actual grant cannot manufacture a second unrelated comparison",grant,(e,s)=>{const r=s.pilot.jianshu.receipt;if(r)e.next.pilot.jianshu.receipt={...r,at:e.next.revision};else e.next.pilot.jianshu.receipt={actor:e.action.actor,left:0,right:1,gift:83,at:e.next.revision,first:0,second:0,winner:0,discarded:[],losses:[],phase:"picking"};});
if(batch)assert.equal(batch.finish(),labels.length);
function invoke(name,t){const path=resolve(work,"sp-combined-scope-"+name+".ndjson");writeFileSync(path,JSON.stringify(t)+"\n");return spawnSync(runner,["prefix",path],{encoding:"utf8",timeout:30000,windowsHide:true});}
const initial=traces[0].initial,old=project(newMatch(yongdiTrial(),2).state);
let scopeControls=0,decodeControls=0;
for(const [name,base,mutate,pass] of [
 ["exact",initial,()=>{},true],
 ["marker-absent",initial,t=>{delete t.pilot.spCombined;},false],
 ["marker-false",initial,t=>{t.pilot.spCombined=false;},false],
 ["omit-yongdi",initial,t=>{delete t.pilot.yongdi;},false],
 ["omit-jianshu",initial,t=>{delete t.pilot.jianshu;},false],
 ["omit-zhenlue",initial,t=>{delete t.pilot.zhenlue;},false],
 ["missing-rule",initial,t=>{t.book.pop();},false],
 ["changed-rule",initial,t=>{t.book[0]=structuredClone(t.book.at(-1));},false],
 ["old-single",old,()=>{},true],
 ["old-explicit-false",old,t=>{t.pilot.spCombined=false;},true],
 ["old-pretends-combined",old,t=>{t.pilot.spCombined=true;},false],
]){
 const t=structuredClone(base);mutate(t);if(pass)checkOpening(t);else assert.throws(()=>checkOpening(t),undefined,name);
 if(proof){const x=invoke(name,{initial:t,moves:[]});assert.equal(x.status,pass?0:1,x.stderr||x.signal);if(pass)assert.match(x.stdout,/Lean accepted 1 game prefix, 0 submitted moves/);else assert.match(x.stderr,/invalid isolated|invalid initial frame|invalid pilot initial projection/);}
 scopeControls++;
}
for(const value of [null,"true",1,{},[]]){
 const t=structuredClone(initial);t.pilot.spCombined=value;assert.throws(()=>checkOpening(t));
 if(proof){const x=invoke("bad-marker-"+decodeControls,{initial:t,moves:[]});assert.equal(x.status,1,x.stderr||x.signal);assert.ok(x.stderr&&!x.stderr.includes("invalid initial frame")&&!x.stderr.includes("invalid isolated")&&!x.stderr.includes("rejected after revision"),x.stderr);}
 decodeControls++;
}
console.log(JSON.stringify({spCombinedVerification:proof,elapsedMs:Date.now()-started,games:traces.length,steps:rows.reduce((n,r)=>n+r.steps,0),negatives:labels,scopeControls,decodeControls,retainedFrames:rows.reduce((n,r)=>n+r.retained,0),fork:rows.reduce((n,r)=>n+r.fork,0),privacy:rows.reduce((n,r)=>n+r.privacy,0)}));
