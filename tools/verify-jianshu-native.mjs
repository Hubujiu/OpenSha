import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {certify,authorize} from "../engine/kernel.ts";
import {catalog} from "../engine/generated.ts";
import {negativeReplays} from "./negative-replays.mjs";
const root=fileURLToPath(new URL("../",import.meta.url)),work=resolve(root,".nsh/verify"),proof=!process.argv.includes("--host"),started=Date.now(),runner=resolve(root,"formal/.lake/build/bin",process.platform==="win32"?"rules.exe":"rules");
mkdirSync(work,{recursive:true});
const expected=JSON.parse(readFileSync(resolve(root,"docs/tasks/jianshu-native-host-receipt.json"),"utf8"));
const out=execFileSync(process.execPath,["--experimental-strip-types","tools/probe-jianshu-native.mjs","--fixed","--capture"],{cwd:root,encoding:"utf8",timeout:120000});
const rows=out.split("\n").filter(l=>l.startsWith("jianshu-fixed ")).map(l=>JSON.parse(l.slice("jianshu-fixed ".length)));
assert.deepEqual(rows,expected.rows,"exact six real Jianshu traces changed");
const isolated=out.split("\n").filter(l=>l.startsWith("jianshu-fork-isolation ")).map(l=>JSON.parse(l.slice("jianshu-fork-isolation ".length)));
assert.ok(isolated.length>0);assert.ok(isolated.every(r=>r.first!==r.second&&r.firstSHA!==r.secondSHA&&r.stale===2));console.log(out.trim());
const traces=rows.map(r=>{
 const path=resolve(work,"jianshu-"+r.seed+"-"+r.strategy+".trace.ndjson");
 if(proof)execFileSync(runner,["verify",path],{stdio:"inherit",timeout:120000});
 const t=JSON.parse(readFileSync(path,"utf8"));
 if(r.seed===0){
  const won=t.moves.map(e=>e.next).find(f=>f.revision===r.compared.revision+1);
  assert.ok(won);const a=won.pilot.jianshu.receipt,p=won.people[a.winner-1];
  assert.equal(a.discarded.length,0);assert.equal(p.hand.length+p.equipment.length,0);
  const done=t.moves.map(e=>e.next).find(f=>f.pilot.jianshu.receipt?.phase==="done");assert.ok(done);
  assert.deepEqual(done.pilot.jianshu.receipt.discarded,[]);assert.deepEqual(done.pilot.jianshu.receipt.losses,[r.receipt.left]);
  console.log("jianshu-empty-winner "+JSON.stringify({revision:won.revision,seat:a.winner-1,hand:p.hand,equipment:p.equipment,doneRevision:done.revision,losses:done.pilot.jianshu.receipt.losses}));
 }
 if(r.seed===13||r.seed===12){
  let before=t.initial,cancels=[],paid=[];
  for(const e of t.moves){
   const a=before.pilot.jianshu,b=e.next.pilot.jianshu;
   if(["card","left","right"].includes(a.stage)&&e.action.kind===0&&e.action.choice===a.menu.length){
    cancels.push(a.stage);assert.equal(b.receipt,null);assert.equal(e.next.transfers.length,0);
    assert.deepEqual(e.next.people,before.people.map(p=>({...p,changes:[],edits:[]})));
   }
   if(a.stage==="penalty"){
    const card=a.menu[e.action.choice],p=before.people[before.actor],where=p.hand.includes(card)?3+4*before.actor:4+4*before.actor;
    const observed={revision:before.revision,seat:before.actor,menu:a.menu,hand:p.hand,equipment:p.equipment};
    assert.deepEqual(observed,r.edgeChoices[paid.length]);
    assert.ok(e.next.transfers.some(m=>m.id===card&&m.src===where&&m.dst===1));
    paid.push({card,where});
   }
   before=e.next;
  }
  assert.deepEqual(cancels,["card","left","right"]);assert.deepEqual(paid.map(p=>p.card),r.receipt.discarded);
  if(r.seed===13)assert.deepEqual(paid,[{card:132,where:3}]);
  else assert.deepEqual(paid,[{card:141,where:12},{card:155,where:12}]);
  console.log("jianshu-edge-physical "+JSON.stringify({seed:r.seed,cancels,choices:r.edgeChoices,paid,losses:r.receipt.losses}));
 }
 return t;
});
const batch=proof?negativeReplays(runner,"identity"):null,labels=[];
const j=s=>s.pilot.jianshu,r=s=>j(s).receipt,hand=i=>3+4*i,gear=i=>4+4*i;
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
const committed=(e,s)=>!r(s)&&!!r(e.next);
const first=(e,s)=>r(s)?.first===0&&r(e.next)?.first>0;
const second=(e,s)=>r(s)?.second===0&&r(e.next)?.second>0;
const penalty=(e,s)=>j(s).stage==="penalty"&&r(e.next)?.discarded.length===r(s).discarded.length+1;
const red=(e,s)=>j(s).stage==="card"&&j(e.next).stage==="left"&&s.people[s.actor].hand.some(id=>catalog[id][2]%2===1);
reject("red card offered as black gift",red,(e,s)=>{j(e.next).card=s.people[s.actor].hand.find(id=>catalog[id][2]%2===1)+1;});
reject("gift selects same comparison role twice",committed,e=>{r(e.next).right=r(e.next).left;});
reject("gift to source itself",committed,e=>{r(e.next).left=r(e.next).actor;});
reject("gift claims no physical payment",committed,e=>{const a=r(e.next);e.next.transfers=e.next.transfers.filter(x=>!(x.id===a.gift&&x.src===hand(a.actor)&&x.dst===hand(a.left)));});
reject("right role outside offered range", (e,s)=>committed(e,s)&&s.people.some((p,i)=>p.life===0&&p.hand.length&&i!==s.actor&&i!==j(s).left-1&&!j(s).menu.includes(i)),(e,s)=>{r(e.next).right=s.people.findIndex((p,i)=>p.life===0&&p.hand.length&&i!==s.actor&&i!==j(s).left-1&&!j(s).menu.includes(i));});
reject("first choice claims other owned card",first,(e,s)=>{const actual=r(e.next).first-1;r(e.next).first=(s.people[r(s).right].hand.find(id=>id!==actual)??actual+1)+1;});
reject("first choice prematurely pays physical card",first,e=>{const a=r(e.next),p=e.next.people[a.left];p.hand=p.hand.filter(id=>id!==a.first-1);e.next.discard.push(a.first-1);e.next.transfers.push({id:a.first-1,src:hand(a.left),dst:1,bottom:false});});
reject("second choice fakes comparison result",second,e=>{const a=r(e.next);a.winner=a.winner?0:a.left+1;});
reject("same physical card plays both private sides",second,e=>{r(e.next).second=r(e.next).first;});
reject("one side never pays compared card",second,e=>{const a=r(e.next);e.next.transfers=e.next.transfers.filter(x=>!(x.id===a.second-1&&x.src===hand(a.right)&&x.dst===1));});
reject("winner discard receipt without actual payment",penalty,(e,s)=>{const card=r(e.next).discarded.at(-1);e.next.transfers=e.next.transfers.filter(x=>!(x.id===card&&x.dst===1&&(x.src===hand(s.actor)||x.src===gear(s.actor))));});
reject("winner discards a different physical card",penalty,(e,s)=>{r(e.next).discarded[r(e.next).discarded.length-1]=(j(s).menu[e.action.choice]+1)%162;});
reject("claimed HP loss lacks actual delta",(e,s)=>r(s)&&r(e.next)?.losses.length>r(s).losses.length,(e,s)=>{const a=r(e.next),target=a.losses[r(s).losses.length];e.next.people[target].changes=e.next.people[target].changes.filter(d=>d.kind!==1);});
reject("missing required completed loser receipt",(e,s)=>r(s)&&r(s).phase!=="done"&&r(e.next)?.phase==="done"&&r(e.next).losses.some(i=>e.next.people[i].life!==2),e=>{let a=r(e.next);a.losses=a.losses.filter(i=>e.next.people[i].life===2);});
reject("refund limited receipt", (e,s)=>r(s)?.phase==="done"&&r(e.next)?.phase==="done",e=>{j(e.next).receipt=null;});
reject("remove entire explicit scope after actual gift",committed,e=>{delete e.next.pilot.jianshu;});
reject("equipment penalty falsely pays from hand",(e,s)=>penalty(e,s)&&s.people[s.actor].equipment.includes(j(s).menu[e.action.choice]),(e,s)=>{const id=j(s).menu[e.action.choice],move=e.next.transfers.find(x=>x.id===id&&x.src===gear(s.actor)&&x.dst===1);move.src=hand(s.actor);});
reject("only one available winner card cannot create a second discard",(e,s)=>penalty(e,s)&&r(s).gift===132&&r(s).actor===3&&r(s).discarded.length===0&&j(s).menu.length===1,(e,s)=>{r(e.next).discarded.push((j(s).menu[0]+1)%162);});
if(batch)assert.equal(batch.finish(),labels.length);
const invoke=(name,t)=>{const path=resolve(work,"jianshu-open-"+name+".ndjson");writeFileSync(path,JSON.stringify(t)+"\n");return spawnSync(runner,["prefix",path],{encoding:"utf8",timeout:30000,windowsHide:true});};
let scopeControls=0,decoderControls=0;
if(proof){
 const p={initial:structuredClone(traces[0].initial),moves:[]};
 for(const [name,mutate,error] of [
  ["exact",()=>{},null],
  ["wrong-book",t=>{t.initial.book.pop();},/invalid isolated Jianshu opening/],
  ["foreign-source",t=>{t.initial.pool[0][0]="msgs-2211-classic";},/invalid isolated Jianshu opening|invalid initial frame/],
  ["mixed-scope",t=>{t.initial.pilot.yongdi={grant:[],menu:[]};},/invalid isolated Jianshu opening|invalid isolated Yongdi opening/],
  ["pregift",t=>{t.initial.pilot.jianshu.receipt={actor:0,left:1,right:2,gift:0,at:1,first:0,second:0,winner:0,discarded:[],losses:[],phase:"picking"};},/invalid pilot initial projection|invalid isolated Jianshu opening/]
 ]){
  const t=structuredClone(p);mutate(t);const x=invoke(name,t);
  if(error){assert.equal(x.status,1,x.stderr||x.signal);assert.match(x.stderr,error);}
  else {assert.equal(x.status,0,x.stderr||x.signal);assert.match(x.stdout,/Lean accepted 1 game prefix, 0 submitted moves/);}
  scopeControls++;
 }
 for(const [name,value] of [["null",null],["scalar","bad"],["missing-receipt",{stage:"",card:0,left:0,menu:[]}],["malformed-receipt",{stage:"",card:0,left:0,menu:[],receipt:{actor:0}}],["bad-menu",{stage:"",card:0,left:0,menu:"x",receipt:null}]]){
  const t=structuredClone(p);t.initial.pilot.jianshu=value;const x=invoke(name,t);
  assert.equal(x.status,1,x.stderr||x.signal);assert.ok(x.stderr&&!x.stderr.includes("invalid initial frame")&&!x.stderr.includes("invalid isolated Jianshu")&&!x.stderr.includes("rejected after revision"),x.stderr);
  decoderControls++;
 }
}
console.log(JSON.stringify({jianshuVerification:proof,elapsedMs:Date.now()-started,games:traces.length,steps:traces.reduce((n,t)=>n+t.moves.length,0),negatives:labels,scopeControls,decoderControls,retainedFrames:rows.reduce((n,r)=>n+r.steps,0),forkIsolation:isolated.length,forkStale:isolated.reduce((n,r)=>n+r.stale,0)}));
