import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {createHash} from "node:crypto";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {certify,checkOpening,project} from "../engine/kernel.ts";
import {newMatch} from "../engine/index.ts";
import {identity} from "../standard/identity.ts";
import {muzhenKey} from "../engine/abilities/xc-binding.ts";
import {catalog} from "../engine/generated.ts";
import {negativeReplays} from "./negative-replays.mjs";
const root=fileURLToPath(new URL("../",import.meta.url)),work=resolve(root,".nsh/verify"),proof=!process.argv.includes("--host"),started=Date.now(),runner=resolve(root,"formal/.lake/build/bin",process.platform==="win32"?"rules.exe":"rules");
mkdirSync(work,{recursive:true});
const expected=JSON.parse(readFileSync(resolve(root,"docs/tasks/xiangchong-native-receipt.json"),"utf8"));
const out=execFileSync(process.execPath,["--experimental-strip-types","tools/probe-xc-native.mjs","--fixed","--capture"],{cwd:root,encoding:"utf8",timeout:120000});
const parse=prefix=>out.split("\n").filter(l=>l.startsWith(prefix)).map(l=>JSON.parse(l.slice(prefix.length)));
const rows=parse("xc-fixed "),cancels=parse("xc-cancel-prefix "),sources=parse("xc-hold-source ");
assert.deepEqual(rows,expected.rows,"three fixed true games changed");
assert.deepEqual(cancels,expected.cancels,"actual cancellation prefixes changed");
assert.deepEqual(sources,expected.sources,"actual hold source evidence changed");
assert.equal(rows.length,4);assert.equal(cancels.length,32);
console.log(out.trim());
for(const r of rows){
 assert.ok(r.winner&&r.privacy===r.restores&&r.retained===r.steps&&r.cancelled.length===8);
 const debt=r.voices.filter(x=>x.skillId==="sk-2902"&&x.branchId==="debt");
 assert.equal(debt.length,new Set(debt.map(x=>x.turn)).size);
 assert.ok(debt.every(v=>r.rows.some(x=>x.kind==="pay"&&x.turn===v.turn&&x.at===v.revision)));
}
const source=sources.find(x=>x.seed===45&&x.held.kind==="use"&&x.held.card===6);
assert.ok(source&&source.revision===71&&source.title==="刚烈");
const heldUse=rows[2].rows;
assert.ok(heldUse.some(x=>x.kind==="track"&&x.revision===69&&x.card===6&&x.physical.some(m=>m.id===6&&m.src===15&&m.dst===2)));
assert.ok(heldUse.some(x=>x.kind==="return"&&x.revision===72&&x.card===6&&x.physical.some(m=>m.id===6&&m.src===2&&m.dst===15)));
const gearRow=rows[3],gearMoves=gearRow.rows.filter(x=>x.kind==="place"&&x.src===4+4*gearRow.owner&&x.ids.length);
assert.equal(gearRow.seed,2);assert.equal(gearMoves.length,3);assert.deepEqual(gearMoves.map(x=>x.revision),[9,151,182]);
assert.ok(gearMoves.every(x=>x.physical.some(m=>m.id===x.card&&m.src===x.src&&m.dst===4+4*x.target)&&x.ids.every(id=>x.physical.some(m=>m.id===id&&m.src===3+4*x.target&&m.dst===3+4*x.actor))));
const traces=rows.map(r=>{
 const path=resolve(work,"xc-"+r.seed+"-"+r.strategy+".trace.ndjson"),raw=readFileSync(path,"utf8");
 assert.equal(createHash("sha256").update(raw).digest("hex"),r.traceSHA);
 if(proof)execFileSync(runner,["verify",path],{stdio:"inherit",timeout:120000});
 return JSON.parse(raw);
});
const canceled=cancels.map(r=>{
 const path=resolve(work,r.file),raw=readFileSync(path,"utf8");
 assert.equal(createHash("sha256").update(raw).digest("hex"),r.sha);
 if(proof)execFileSync(runner,["prefix",path],{stdio:"inherit",timeout:120000});
 const t=JSON.parse(raw);assert.equal(t.moves.length,r.moves);
 return t;
});
const batch=proof?negativeReplays(runner,"identity"):null,labels=[];
const x=s=>s.pilot.xc;
const rec=(e,k)=>x(e.next)?.receipts.find(r=>r.kind===k);
function reject(label,predicate,mutate,inputs=traces){
 for(const tr of inputs){let s=tr.initial;
  for(let i=0;i<tr.moves.length;i++){
   const e=tr.moves[i],w=predicate(e,s);
   if(w){const clone=structuredClone(e);mutate(clone,s,w);
    assert.throws(()=>certify(s,clone.next,clone.action),undefined,label+" host accepted");
    if(batch)batch.add(label,{initial:tr.initial,moves:[...tr.moves.slice(0,i),clone]},s.revision);
    labels.push(label);return;}
   s=e.next;
  }
 }
 throw Error("No actual source for "+label);
}
reject("erase entire owner projection after actual draft",e=>x(e.next),e=>{delete e.next.pilot.xc;});
reject("forge owner for true single payment",e=>rec(e,"track"),e=>{rec(e,"track").actor=(x(e.next).owner+1)%e.next.people.length;});
reject("single payment receipt has false physical source",e=>rec(e,"track"),e=>{rec(e,"track").src=(rec(e,"track").src+4);});
reject("duplicate track receipt for the same single action",e=>rec(e,"track"),e=>{x(e.next).receipts.push(structuredClone(rec(e,"track")));});
reject("forge single payment during a real private choice",e=>rec(e,"gift"),e=>{const r=rec(e,"gift");x(e.next).receipts.push({...r,kind:"track",card:r.ids[0],src:3+4*r.actor,target:r.target,ids:[]});});
const preserved=(e,s)=>x(s)?.paid.find(p=>x(e.next)?.paid.some(q=>q.card===p.card&&q.at===p.at)&&!rec(e,"track"));
reject("erase actual retained physical payment across nested choice",preserved,(e,s,p)=>{x(e.next).paid=x(e.next).paid.filter(q=>q.card!==p.card);},[traces[2]]);
reject("rewrite already paid original revision",preserved,(e,s,p)=>{x(e.next).paid.find(q=>q.card===p.card).at++;},[traces[2]]);
reject("direct single discard falsely claims a response provenance",e=>rec(e,"hold")&&x(e.next).held.kind==="discard",e=>{x(e.next).held.kind="response";});
reject("direct dismantle hold has no witnessed prior transfer",e=>rec(e,"hold")&&x(e.next).held.kind==="discard",e=>{rec(e,"hold").cursor=0;});
reject("hold names the wrong current compensating seat",e=>rec(e,"hold"),e=>{rec(e,"hold").target=(rec(e,"hold").target+1)%e.next.people.length;});
const compensated=e=>rec(e,"give")||rec(e,"return");
reject("refund once-per-other-turn budget after real compensation",compensated,(e,s)=>{x(e.next).usedTurn=x(s).usedTurn;});
reject("erase required cumulative compensation debt",(e,s)=>compensated(e)&&x(e.next).debt>0,e=>{x(e.next).debt--;});
reject("random compensation card falsely attributed to another physical seat",e=>rec(e,"give"),e=>{rec(e,"give").src+=4;});
reject("physical returned equipment never genuinely equipped",e=>{const r=rec(e,"return");return r&&catalog[r.card][1]===3?r:null;},(e,s,r)=>{e.next.transfers=e.next.transfers.filter(m=>!(m.id===r.card&&m.src===2&&m.dst===4+4*r.actor));});
reject("actual preparation cannot pay another card",e=>rec(e,"pay"),e=>{const r=rec(e,"pay");r.ids=[(r.card+1)%162];});
reject("duplicate the same preparation debt payment",e=>rec(e,"pay"),e=>{const r=rec(e,"pay");x(e.next).receipts.push(structuredClone(r));x(e.next).debt=Math.max(0,x(e.next).debt-1);});
const owned=(s,i)=>[...s.people[i].hand,...s.people[i].equipment],own=(i,z)=>z===3+4*i||z===4+4*i;
function at(s,t,i,cursor){const cards=new Set(owned(s,i));for(const m of t.transfers.slice(0,cursor)){if(own(i,m.src))cards.delete(m.id);if(own(i,m.dst))cards.add(m.id);}return cards;}
reject("cannot clear remaining debt while actual payable cards exist",(e,s)=>{const r=rec(e,"pay");return r&&x(e.next).debt>0&&at(s,e.next,r.actor,r.cursor).size?r:null;},(e,s,r)=>{x(e.next).receipts.push({...r,kind:"clear",card:0,ids:[],src:0});x(e.next).debt=0;});
reject("Muzhen two gifts are distinct physical cards",e=>rec(e,"gift"),e=>{const r=rec(e,"gift");r.ids=[r.ids[0],r.ids[0]];});
reject("Muzhen gift equipment has false physical recipient",e=>rec(e,"gift"),e=>{rec(e,"gift").target=x(e.next).owner;});
reject("Muzhen cannot refund the first mode's spent quota",e=>rec(e,"gift"),e=>{e.next.flags=e.next.flags.filter(f=>f!==muzhenKey+"/1");});
reject("Muzhen cannot refund the second mode's spent quota",e=>rec(e,"place"),e=>{e.next.flags=e.next.flags.filter(f=>f!==muzhenKey+"/2");});
reject("Muzhen placed equipment cannot replace a fabricated target",e=>x(e.next)?.menu.find(m=>m?.stage==="placeDone"),e=>{x(e.next).menu.find(m=>m?.stage==="placeDone").target=x(e.next).owner;});
reject("Muzhen random hand receipt cannot claim an unrelated card",e=>{const r=rec(e,"place");return r?.ids.length?r:null;},e=>{const r=rec(e,"place");r.ids=[(r.ids[0]+1)%162];});
reject("private staging cannot invent a different carried physical card",e=>x(e.next)?.menu.find(m=>m?.stage==="giftTake"),e=>{const m=x(e.next).menu.find(m=>m?.stage==="giftTake");m.first=(m.first+1)%162;});
reject("actual cancellation cannot spend a hidden quota",(e,s)=>x(s)?.menu[e.action.choice]===null&&e.action.kind===0,e=>{e.next.flags.push(muzhenKey+"/1");},canceled);
reject("equipped source cannot be claimed to have left the hand",e=>{const r=rec(e,"place");return r&&r.src===4+4*r.actor?r:null;},e=>{const r=rec(e,"place");r.src=3+4*r.actor;},[traces[3]]);
if(batch)assert.equal(batch.finish(),labels.length);
function invoke(name,t){const path=resolve(work,"xc-control-"+name+".ndjson");writeFileSync(path,JSON.stringify(t)+"\n");return spawnSync(runner,["prefix",path],{encoding:"utf8",timeout:30000,windowsHide:true});}
const initial=traces[0].initial,legacy=project(newMatch(identity(5),0).state);
let scopeControls=0,decodeControls=0;
for(const [name,base,mutate,pass] of [
 ["exact-xc-opening",initial,()=>{},true],
 ["no-xc-legacy",legacy,()=>{},true],
 ["missing-standard-rule",initial,s=>{s.book.pop();},false],
 ["same-length-changed-rule",initial,s=>{s.book[0]=structuredClone(s.book.at(-1));},false],
 ["foreign-pilot-in-xc-pool",initial,s=>{s.pool[0][0]="msgs-1556-classic";},false],
 ["fabricated-early-xc",initial,s=>{s.pilot.xc={owner:0,usedTurn:0,debt:0,paid:[],held:null,receipts:[],menu:[]};},false],
]){
 const f=structuredClone(base);mutate(f);if(pass)checkOpening(f);else assert.throws(()=>checkOpening(f),undefined,name);
 if(proof){const p=invoke(name,{initial:f,moves:[]});assert.equal(p.status,pass?0:1,p.stderr||p.signal);if(pass)assert.match(p.stdout,/Lean accepted 1 game prefix, 0 submitted moves/);else assert.match(p.stderr,/invalid (Xiang Chong opening|initial frame|pilot continuation)/);}
 scopeControls++;
}
for(const [name,value] of [["explicit-null",null],["scalar-false",false],["object-missing",{}],["bad-paid",{owner:0,usedTurn:0,debt:0,paid:"x",held:null,receipts:[],menu:[]}],["bad-menu",{owner:0,usedTurn:0,debt:0,paid:[],held:null,receipts:[],menu:[{kind:"xc",stage:"pay",actor:0,at:1,card:"x"}]}],["bad-take",{owner:0,usedTurn:0,debt:0,paid:[],held:null,receipts:[],menu:[],takeMenu:"x"}],["bad-held",{owner:0,usedTurn:0,debt:0,paid:[],held:false,receipts:[],menu:[]}]]){
 const f=structuredClone(legacy);f.pilot.xc=value;assert.throws(()=>checkOpening(f),undefined,name);
 if(proof){const p=invoke(name,{initial:f,moves:[]});assert.equal(p.status,1,p.stderr||p.signal);assert.ok(p.stderr&&!p.stderr.includes("invalid initial frame")&&!p.stderr.includes("invalid Xiang Chong opening")&&!p.stderr.includes("invalid pilot continuation")&&!p.stderr.includes("rejected after revision"),p.stderr);}
 decodeControls++;
}
console.log(JSON.stringify({xcVerification:proof,elapsedMs:Date.now()-started,games:rows.length,steps:rows.reduce((n,r)=>n+r.steps,0),negative:labels,scopeControls,decodeControls,cancellationPrefixes:cancels.length,cancellationMoves:cancels.reduce((n,r)=>n+r.moves,0),retainedFrames:rows.reduce((n,r)=>n+r.retained,0),actualSkillAddresses:rows.reduce((n,r)=>n+r.voices.length,0)}));
