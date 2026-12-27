import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {certify,authorize} from "../engine/kernel.ts";
import {catalog} from "../engine/generated.ts";
import {negativeReplays} from "./negative-replays.mjs";
const root=fileURLToPath(new URL("../",import.meta.url)),work=resolve(root,".nsh/verify"),proof=!process.argv.includes("--host"),started=Date.now(),runner=resolve(root,"formal/.lake/build/bin",process.platform==="win32"?"rules.exe":"rules");
mkdirSync(work,{recursive:true});
const expected=JSON.parse(readFileSync(resolve(root,"docs/tasks/zhenlue-host-receipt.json"),"utf8"));
const out=execFileSync(process.execPath,["--experimental-strip-types","tools/probe-zhenlue-native.mjs","--fixed","--capture"],{cwd:root,encoding:"utf8",timeout:120000});
const rows=out.split("\n").filter(l=>l.startsWith("zhenlue-fixed ")).map(l=>JSON.parse(l.slice("zhenlue-fixed ".length)));
assert.deepEqual(rows,expected.rows,"exact four real ZhenLue histories changed");console.log(out.trim());
const alt=out.split("\n").filter(l=>l.startsWith("zhenlue-alternative-accepted ")).map(l=>JSON.parse(l.slice("zhenlue-alternative-accepted ".length)));
const accepted=alt.find(x=>x.seed===2&&x.revision===97&&x.card===132&&x.face==="过河拆桥"&&x.family===1&&x.target===2);
assert.ok(accepted);for(const a of alt){
 assert.ok(a.family!==2);
 const path=resolve(work,a.path),bytes=readFileSync(path,"utf8");assert.equal(createHash("sha256").update(bytes).digest("hex"),a.prefixSHA);
 if(proof)execFileSync(runner,["prefix",path],{stdio:"inherit",timeout:120000});
}
const z=s=>s.pilot.zhenlue,hand=i=>3+4*i,gear=i=>4+4*i,stored=i=>6+4*i;
const traces=rows.map(r=>{
 const path=resolve(work,"zhenlue-"+r.seed+".trace.ndjson");
 if(proof)execFileSync(runner,["verify",path],{stdio:"inherit",timeout:120000});
 const t=JSON.parse(readFileSync(path,"utf8"));
 if(r.seed===0){
  const prev=t.moves.find(e=>e.next.revision===70).next,next=t.moves.find(e=>e.next.revision===71);
  assert.ok(prev.people[0].storage.includes(110));assert.ok(next.next.transfers.some(m=>m.id===110&&m.src===stored(0)&&m.dst===2));
  assert.deepEqual(z(next.next).created,[{card:110,actor:0,name:"无懈可击",family:1,stamp:71,locked:false}]);
  console.log("zhenlue-actual-stored-origin "+JSON.stringify({revision:70,source:0,card:110,zone:stored(0),owned:prev.people[0].storage,payment:next.next.transfers.filter(m=>m.id===110)}));
 }
 if(r.seed===20){
  const prev=t.moves.find(e=>e.next.revision===123).next,next=t.moves.find(e=>e.next.revision===124).next;
  assert.ok(prev.people[0].hand.some(id=>catalog[id][0]==="无懈可击"));
  assert.ok(z(next).vetoes.some(x=>x.card===111&&x.actor===4&&x.kind==="counter"));
  assert.ok(!z(next).windows.some(w=>w.latest===111&&next.windows.some(x=>x.kind===0&&x.subject===w.subject&&x.seats.length)));
  console.log("zhenlue-actual-recounter-veto "+JSON.stringify({revision:123,actor:4,card:111,otherCounter:prev.people[0].hand.filter(id=>catalog[id][0]==="无懈可击"),priorWindow:z(prev).windows[0],after:z(next).windows}));
 }
 return t;
});
const batch=proof?negativeReplays(runner,"identity"):null,labels=[];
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
const issued=(e,s)=>z(e.next)?.created[0];
const locked=(e,s)=>z(e.next)?.created.find(o=>o.locked);
const persistent=(e,s)=>!z(e.next)?.created.length&&z(e.next)?.active.find(o=>z(s)?.active.some(p=>p.card===o.card));
const window=(e,s)=>z(e.next)?.windows.find(w=>e.next.windows.some(x=>x.kind===0&&x.subject===w.subject&&x.seats.length));
const veto=(e,s)=>z(e.next)?.vetoes[0];
reject("false actual trick issuer",locked,(e,s,o)=>{o=z(e.next).created[0];o.actor=(o.actor+1)%s.people.length;});
reject("fake same-family effective card name",issued,(e,s,o)=>{z(e.next).created[0].name=o.family===1?(o.name==="决斗"?"顺手牵羊":"决斗"):(o.name==="乐不思蜀"?"兵粮寸断":"乐不思蜀");});
reject("erase protected source lock",locked,e=>{z(e.next).created[0].locked=false;});
reject("grant ordinary source lock to unrelated hero",(e,s)=>z(e.next)?.created.find(o=>o.family===1&&!o.locked),e=>{z(e.next).created[0].locked=true;});
reject("created provenance without physical paid move",issued,(e,s,o)=>{e.next.transfers=e.next.transfers.filter(m=>!(m.id===o.card&&m.dst===2));});
reject("actual stored card falsely attributed to other cargo owner",(e,s)=>z(e.next)?.created.find(o=>s.people[o.actor].storage.includes(o.card)),(e,s,o)=>{e.next.transfers.find(m=>m.id===o.card&&m.dst===2).src=stored((o.actor+1)%s.people.length);});
reject("origin fabricated on non-use",persistent,(e,s,o)=>{z(e.next).created=[{...o,stamp:e.next.revision}];});
reject("erase still physical active origin",persistent,(e,s,o)=>{z(e.next).active=z(e.next).active.filter(x=>x.card!==o.card);});
reject("rewrite already paid immutable actor",persistent,(e,s,o)=>{z(e.next).active.find(x=>x.card===o.card).actor=(o.actor+1)%s.people.length;});
reject("counter base lies about physical source actor",window,(e,s,w)=>{z(e.next).windows.find(x=>x.base===w.base).actor=(w.actor+1)%s.people.length;});
reject("counter latest source actor forged",window,(e,s,w)=>{z(e.next).windows.find(x=>x.latest===w.latest).latestActor=(w.latestActor+1)%s.people.length;});
reject("protected resolving original cannot open new counter seats",(e,s)=>z(e.next)?.active.find(o=>o.locked&&o.name!=="无懈可击"&&e.next.resolving.includes(o.card)),(e,s,o)=>{
 const subject=(o.actor+1)%s.people.length;
 e.next.windows.push({kind:0,subject,seats:[subject],chain:[],cancelled:false});
 z(e.next).windows.push({base:o.card,actor:o.actor,latest:o.card,latestActor:o.actor,subject,judging:false});
});
reject("protected Nullification falsely offers another counter",(e,s)=>z(e.next)?.created.find(o=>o.locked&&o.name==="无懈可击")&&z(s).windows[0],(e,s,w)=>{
 const o=z(e.next).created[0],origin=z(s).active.find(x=>x.card===w.base),subject=w.subject,seat=(o.actor+1)%s.people.length;
 z(e.next).active=[origin,o];e.next.resolving=[origin.card,o.card];e.next.discard=e.next.discard.filter(id=>id!==origin.card&&id!==o.card);
 e.next.windows=[{kind:0,subject,seats:[seat],chain:[o.card],cancelled:true}];
 z(e.next).windows=[{base:origin.card,actor:origin.actor,latest:o.card,latestActor:o.actor,subject,judging:w.judging}];
});
reject("veto claims unrelated source actor",veto,(e,s,v)=>{z(e.next).vetoes[0].actor=(v.actor+1)%s.people.length;});
reject("effective delayed target illegally chosen", (e,s)=>rows.flatMap(r=>r.delayNormal).find(x=>x.revision===s.revision&&x.actor===e.action.actor&&e.action.costs.includes(x.card)&&e.action.targets.includes(x.chosen)&&catalog.find(c=>c[0]===(e.action.name||catalog[x.card][0]))?.[1]===2&&s.people[x.target].general==="msgs-1190-classic"),(e,s,w)=>{e.action={...e.action,targets:[w.target]};},true);
reject("remove isolated source projection during paid ordinary",locked,e=>{delete e.next.pilot.zhenlue;});
if(batch)assert.equal(batch.finish(),labels.length);

const invoke=(name,t)=>{const path=resolve(work,"zhenlue-open-"+name+".ndjson");writeFileSync(path,JSON.stringify(t)+"\n");return spawnSync(runner,["prefix",path],{encoding:"utf8",timeout:30000,windowsHide:true});};
let scopeControls=0,decoderControls=0;
if(proof){
 const p={initial:structuredClone(traces[1].initial),moves:[]};
 for(const [name,mutate,error] of [
  ["exact",()=>{},null],
  ["wrong-book",t=>{t.initial.book.pop();},/invalid isolated ZhenLue opening/],
  ["foreign-source",t=>{t.initial.pool[0][0]="msgs-2211-classic";},/invalid isolated ZhenLue opening|invalid initial frame/],
  ["mixed-scope",t=>{t.initial.pilot.yongdi={grant:[],menu:[]};},/invalid isolated ZhenLue opening|invalid isolated Yongdi opening/],
  ["pre-origin",t=>{t.initial.pilot.zhenlue.active=[{card:121,actor:0,name:"万箭齐发",family:1,stamp:1,locked:true}];},/invalid pilot initial projection|invalid isolated ZhenLue opening/]
 ]){
  const t=structuredClone(p);mutate(t);const x=invoke(name,t);
  if(error){assert.equal(x.status,1,x.stderr||x.signal);assert.match(x.stderr,error);}
  else {assert.equal(x.status,0,x.stderr||x.signal);assert.match(x.stdout,/Lean accepted 1 game prefix, 0 submitted moves/);}
  scopeControls++;
 }
 for(const [name,value] of [["null",null],["scalar","bad"],["missing-windows",{active:[],created:[],vetoes:[]}],["wrong-array",{active:"bad",created:[],vetoes:[],windows:[]}],["malformed-source",{active:[{card:121}],created:[],vetoes:[],windows:[]}]]){
  const t=structuredClone(p);t.initial.pilot.zhenlue=value;const x=invoke(name,t);
  assert.equal(x.status,1,x.stderr||x.signal);assert.ok(x.stderr&&!x.stderr.includes("invalid initial frame")&&!x.stderr.includes("invalid isolated ZhenLue")&&!x.stderr.includes("rejected after revision"),x.stderr);
  decoderControls++;
 }
}
console.log(JSON.stringify({zhenlueVerification:proof,elapsedMs:Date.now()-started,games:traces.length,steps:traces.reduce((n,t)=>n+t.moves.length,0),negatives:labels,scopeControls,decoderControls,alternativePrefixes:alt.length,retainedFrames:rows.reduce((n,r)=>n+r.retained,0)}));
