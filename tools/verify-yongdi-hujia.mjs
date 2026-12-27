import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {certify,authorize} from "../engine/kernel.ts";
import {negativeReplays} from "./negative-replays.mjs";
const root=fileURLToPath(new URL("../",import.meta.url)),work=resolve(root,".nsh/verify"),proof=!process.argv.includes("--host"),start=Date.now();
const runner=resolve(root,"formal/.lake/build/bin",process.platform==="win32"?"rules.exe":"rules");
mkdirSync(work,{recursive:true});
const expected=JSON.parse(readFileSync(resolve(root,"docs/tasks/yongdi-hujia-host-receipt.json"),"utf8"));
const out=execFileSync(process.execPath,["--experimental-strip-types","tools/probe-yongdi-controls.mjs","--fixed","--capture"],{cwd:root,encoding:"utf8",timeout:120000});
const rows=out.split("\n").filter(l=>l.startsWith("yongdi-fixed ")).map(l=>JSON.parse(l.slice("yongdi-fixed ".length)));
assert.deepEqual(rows,expected.rows,"exact grant, deny and normal host histories changed");console.log(out.trim());
assert.ok(rows[0].grant&&rows[0].grantedCalls>0&&rows[0].assisted>0);
assert.ok(rows[1].withoutGrant>0&&!rows[1].grant&&!rows[1].grantedCalls);
assert.ok(rows[2].normal>0&&!rows[2].grant);
const traces=rows.map(r=>{
 const path=resolve(work,"yongdi-"+r.policy+"-"+r.seed+".trace.ndjson");
 if(proof)execFileSync(runner,["verify",path],{stdio:"inherit",timeout:120000});
 return JSON.parse(readFileSync(path,"utf8"));
});
const batch=proof?negativeReplays(runner,"identity"):null,labels=[];
const y=s=>s.pilot.yongdi,src=s=>s.people[s.actor];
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
const issued=(e,s)=>y(s)?.grant.length===0&&y(e.next)?.grant.length===3;
const waiting=(e,s)=>y(s)?.menu.length===1&&e.action.kind===0&&e.action.choice===1;
const granted=(e,s)=>y(s)?.grant.length===3&&y(e.next)?.grant.length===3;
const ready=(e,s)=>y(s)?.menu.length===0&&y(e.next)?.menu.length===1;
reject("grant from wrong issuer",issued,(e,s)=>{y(e.next).grant[0]=y(e.next).grant[1];});
reject("grant to identity lord",issued,(e,s)=>{y(e.next).grant[1]=s.first;});
reject("grant future receipt revision",issued,e=>{y(e.next).grant[2]++;});
reject("grant without explicit source projection",issued,e=>{delete e.next.pilot.yongdi;});
reject("grant without mandatory growth",issued,e=>{const p=e.next.people[y(e.next).grant[1]];p.cap--;p.changes=p.changes.filter(d=>d.kind!==5);});
reject("two growth deltas on one grant",issued,e=>{const p=e.next.people[y(e.next).grant[1]];p.cap++;p.changes.push({kind:5,amount:1});});
reject("cancellation issues grant",waiting,(e,s)=>{const r=y(s).menu[0];y(e.next).grant=[s.actor,r,e.next.revision];y(e.next).menu=[];});
reject("phantom growth on cancellation",waiting,(e,s)=>{const p=e.next.people[y(s).menu[0]];p.cap++;p.changes.push({kind:5,amount:1});});
reject("removing prior entitlement",granted,e=>{y(e.next).grant=[];});
reject("rewriting immutable grant recipient",granted,(e,s)=>{y(e.next).grant[1]=s.first;});
reject("claiming a new identity role",granted,(e,s)=>{const i=y(s).grant[1];[e.next.people[i].role,e.next.people[s.first].role]=[e.next.people[s.first].role,e.next.people[i].role];});
reject("inventing damage-free offer",ready,e=>{const p=e.next.people[e.next.actor];const d=p.changes.find(d=>d.kind===0);p.hp+=d.amount;p.changes=p.changes.filter(d=>d.kind!==0);});
reject("printed nonlord without grant calls Hujia",(e,s)=>s.prompt===5&&s.demand===1&&src(s)?.general==="曹操"&&src(s).role!==0&&!y(s)?.grant.length,e=>{e.action={...e.action,kind:1,name:"护驾",choice:0,costs:[],targets:[]};},true);
if(batch)assert.equal(batch.finish(),labels.length);
const invoke=(name,t)=>{const path=resolve(work,"yongdi-open-"+name+".ndjson");writeFileSync(path,JSON.stringify(t)+"\n");return spawnSync(runner,["prefix",path],{encoding:"utf8",timeout:30000,windowsHide:true});};
let scopeControls=0,decodeControls=0;
if(proof){
 const scoped={initial:structuredClone(traces[0].initial),moves:[]},legacy={initial:structuredClone(traces[2].initial),moves:[]};
 for(const [name,orig,mutate,error] of [
  ["scope-exact",scoped,()=>{},null],
  ["legacy-exact",legacy,()=>{},null],
  ["preissued",scoped,t=>{t.initial.pilot.yongdi.grant=[2,4,1];},/invalid pilot initial projection|invalid isolated Yongdi opening/],
  ["missing-rule",scoped,t=>{t.initial.book.pop();},/invalid isolated Yongdi opening/],
  ["foreign-source",scoped,t=>{t.initial.pool[0][0]="msgs-2211-classic";},/invalid isolated Yongdi opening|invalid initial frame/]
 ]){
  const t=structuredClone(orig);mutate(t);const r=invoke(name,t);
  if(error){assert.equal(r.status,1,r.stderr||r.signal);assert.match(r.stderr,error);}
  else {assert.equal(r.status,0,r.stderr||r.signal);assert.match(r.stdout,/Lean accepted 1 game prefix, 0 submitted moves/);}
  scopeControls++;
 }
 for(const [name,value] of [["null",null],["scalar","bad"],["bad-grant",{grant:"bad",menu:[]}],["missing-menu",{grant:[]}]]){
  const t=structuredClone(scoped);t.initial.pilot.yongdi=value;const r=invoke(name,t);
  assert.equal(r.status,1,r.stderr||r.signal);assert.ok(r.stderr&&!r.stderr.includes("invalid initial frame")&&!r.stderr.includes("invalid isolated Yongdi")&&!r.stderr.includes("rejected after revision"),r.stderr);
  decodeControls++;
 }
}
console.log(JSON.stringify({yongdiVerification:proof,elapsedMs:Date.now()-start,games:traces.length,steps:traces.reduce((n,t)=>n+t.moves.length,0),negatives:labels,scopeControls,decodeControls}));
