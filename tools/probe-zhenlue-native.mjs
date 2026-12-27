import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {newMatch,submit,restore,encode,perspective,chooseBotAction,checkState,legalActions,trySubmit} from "../engine/index.ts";
import {project,command,authorize,certify} from "../engine/kernel.ts";
import {catalog} from "../engine/generated.ts";
import {zhenlueTrial} from "../standard/zhenlue-pilot.ts";
import {yongdiVersion} from "../engine/abilities/yongdi-binding.ts";
const mode=zhenlueTrial(),hash=x=>createHash("sha256").update(x).digest("hex"),start=Date.now();
const face=(g,a)=>a.as??g.scenario.cards[a.card]?.name;
const family=(g,a)=>catalog.find(c=>c[0]===face(g,a))?.[1];
const counterHands=(g,actor)=>g.players.filter(p=>p.seat!==actor&&p.life==="alive"&&p.hand.some(id=>g.scenario.cards[id].name==="无懈可击")).map(p=>p.seat);
function game(seed){
 let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]},ordinary=[],counter=[],delayBlocked=[],delayNormal=[],normalReplies=[],restores=0,retained=0,negatives=0,issued=new Map(),lightningMoved=[];
 while(m.state.prompt&&trace.moves.length<900){
  const g=m.state,q=g.prompt,p=g.players[q.actor],acts=legalActions(g),v=perspective(g,q.actor),s=project(g),z=s.pilot.zhenlue;
  let choice=chooseBotAction(v),owner=g.players.find(p=>p.general?.versionKey===yongdiVersion),testedDelay=null;
  if(q.kind==="draft"){const i=v.candidates.findIndex(c=>c.versionKey===yongdiVersion);if(i>=0)choice=acts[i];}
  if(q.kind==="counter"){
   const r=acts.find(a=>a.type==="respond");
   if(r)choice=r;
   if(r&&p===owner){
    const cold=restore(mode,encode(m));assert.deepEqual(project(cold.state),s);m=cold;restores++;
   }
  }
  if(q.kind==="play"&&owner?.life==="alive"){
   for(const a of acts.filter(a=>a.type==="play"&&family(g,a)===2&&a.target!==owner.seat&&a.target!==null)){
    const fake={...a,target:owner.seat},cmd=command(fake);
    const noVeto={...s,pilot:{...s.pilot}};delete noVeto.pilot.zhenlue;
    try{authorize(noVeto,cmd);}catch{continue;}
    const alternatives=acts.filter(x=>x.type==="play"&&x.card===a.card&&x.target===owner.seat);
    if(alternatives.length)console.log("zhenlue-delay-alternatives "+JSON.stringify({seed,revision:g.revision,desired:{card:a.card,face:face(g,a),target:owner.seat},actual:alternatives.map(x=>({card:x.card,face:face(g,x),family:family(g,x),target:x.target}))}));
    assert.ok(!alternatives.some(x=>family(g,x)===2),"Actual delayed trick target remained legal");
    if(alternatives.length){
     const alt=alternatives.find(x=>family(g,x)!==2);assert.ok(alt);
     const oldFrame=project(m.state);authorize(oldFrame,command(alt));const sibling=submit(m,alt),newFrame=project(sibling.state);
     assert.deepEqual(project(m.state),oldFrame);assert.deepEqual(project(restore(mode,encode(sibling)).state),newFrame);
     const prefix={initial:trace.initial,moves:[...trace.moves,{action:command(alt),next:newFrame}]};
     const raw=JSON.stringify(prefix)+"\n",name="zhenlue-alternative-"+seed+"-"+g.revision;
     if(process.argv.includes("--capture")){const root=fileURLToPath(new URL("../",import.meta.url)),work=resolve(root,".nsh/verify");mkdirSync(work,{recursive:true});writeFileSync(resolve(work,name+".trace.ndjson"),raw);}
     console.log("zhenlue-alternative-accepted "+JSON.stringify({seed,revision:g.revision,card:alt.card,face:face(g,alt),family:family(g,alt),target:owner.seat,path:name+".trace.ndjson",prefixSHA:hash(raw),moves:prefix.moves.length}));
    }
    assert.throws(()=>authorize(s,cmd));assert.equal(trySubmit(m,fake).accepted,false);
    testedDelay={revision:g.revision,actor:q.actor,target:owner.seat,card:a.card,face:face(g,a),permittedTarget:a.target};delayBlocked.push(testedDelay);negatives++;
    if(p!==owner)choice=a;
    break;
   }
   if(p===owner&&counterHands(g,p.seat).length){
    const ordinary=acts.find(a=>a.type==="play"&&family(g,a)===1);
    if(ordinary)choice=ordinary;
   }else if(p!==owner&&owner.hand.some(id=>g.scenario.cards[id].name==="无懈可击")){
    const ordinary=acts.find(a=>a.type==="play"&&family(g,a)===1);
    if(ordinary)choice=ordinary;
   }
  }
  const retainedState=m.state,oldBytes=JSON.stringify(project(retainedState)),c=command(choice);
  try{m=submit(m,choice);checkState(m.state);assert.equal(JSON.stringify(project(retainedState)),oldBytes);retained++;}
  catch(error){console.log("zhenlue-error "+JSON.stringify({seed,revision:g.revision,prompt:q.kind,choice,error:String(error)}));throw error;}
  const n=m.state,t=project(n),b=t.pilot.zhenlue;
  for(const o of b.created){
   assert.equal(o.actor,c.actor);assert.ok(c.costs.includes(o.card));
   issued.set(o.card,{...o,beforeCounters:counterHands(g,o.actor),revision:g.revision,action:c.kind,subject:choice.target??null});
   if(o.locked){
    assert.throws(()=>certify(s,{...t,pilot:{...t.pilot,zhenlue:{...b,created:b.created.map(x=>({...x,actor:(o.actor+1)%s.people.length}))}}},c));negatives++;
   }
  }
  for(const event of b.vetoes){
   const r=issued.get(event.card);assert.ok(r?.locked);assert.equal(event.actor,r.actor);
   assert.ok(!b.windows.some(w=>w.latest===event.card&&t.windows.some(x=>x.kind===0&&x.subject===w.subject&&x.seats.length)));
   const row={...event,origin:r,boundary:g.revision};
   (event.kind==="trick"?ordinary:counter).push(row);
  }
  if(q.kind==="counter"&&choice.type==="respond"){
   const w=z.windows[0];if(w&&w.latestActor!==owner?.seat)normalReplies.push({revision:g.revision,actor:q.actor,card:choice.card,source:w.latestActor,subject:w.subject});
  }
  if(testedDelay&&choice.type==="play"&&family(g,choice)===2&&choice.card===testedDelay.card&&choice.target===testedDelay.permittedTarget){
   const actual=b.created.find(x=>x.card===choice.card&&x.family===2);assert.ok(actual);delayNormal.push({...testedDelay,chosen:choice.target});
  }
  if(owner&&t.people[owner.seat].delayKinds.includes(2)&&!s.people[owner.seat].delayKinds.includes(2))lightningMoved.push(g.revision);
  assert.equal(t.pilot.jianshu,undefined);assert.equal(t.pilot.yongdi,undefined);
  trace.moves.push({action:c,next:t});
 }
 const save=encode(m);if(m.state.result)assert.equal(encode(restore(mode,save)),save);
 if(process.argv.includes("--capture")){const root=fileURLToPath(new URL("../",import.meta.url)),work=resolve(root,".nsh/verify");mkdirSync(work,{recursive:true});writeFileSync(resolve(work,"zhenlue-"+seed+".trace.ndjson"),JSON.stringify(trace)+"\n");writeFileSync(resolve(work,"zhenlue-"+seed+".save.json"),save);}
 return {seed,steps:trace.moves.length,winner:m.state.result,ordinary,counter,delayBlocked,delayNormal,normalReplies,restores,retained,negatives,lightningMoved,traceSHA:hash(JSON.stringify(trace)+"\n"),saveSHA:hash(save)};
}
if(process.argv.includes("--fixed")){
 for(const seed of [0,1,2,20])console.log("zhenlue-fixed "+JSON.stringify(game(seed)));
}else{
const covered=new Set(),results=[];
for(let seed=0;seed<180&&results.length<60;seed++){
 if(!newMatch(mode,seed).state.draft?.pool.some(row=>row.some(p=>p.versionKey===yongdiVersion)))continue;
 const r=game(seed);results.push(r);
 if(r.winner){
  if(r.ordinary.some(e=>e.origin.beforeCounters.length))covered.add("ordinary");
  if(r.counter.some(e=>e.origin.beforeCounters.length))covered.add("counter");
  if(r.delayBlocked.length&&r.delayNormal.length)covered.add("delay");
  if(r.normalReplies.length)covered.add("normal");
 }
 console.log("zhenlue-trial "+JSON.stringify(r));
 if(covered.size===4)break;
}
console.log("zhenlue-summary "+JSON.stringify({covered:[...covered],elapsedMs:Date.now()-start,tries:results.length}));
assert.equal(covered.size,4,"No genuine bounded ordinary/counter/delay/normal controls");

}
