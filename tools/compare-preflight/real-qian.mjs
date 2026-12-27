import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {pilotIdentity} from "../../standard/hero-pilot.ts";
import {newMatch,submit,trySubmit,restore,encode,perspective,chooseBotAction,checkState} from "../../engine/index.ts";
import {project,command} from "../../engine/kernel.ts";
import {printed} from "../../engine/abilities/filters.ts";
const version="msgs-12848-classic",key=version+"/sk-12853",zhenfu=version+"/sk-12854",mode=pilotIdentity(5,version),dir=".nsh/verify/qian-shixia";
mkdirSync(dir,{recursive:true});const sha=x=>createHash("sha256").update(x).digest("hex");
function reject(m,a){const r=trySubmit(m,a);assert.equal(r.accepted,false);assert.equal(encode(r.match),encode(m));}
function pair(g,desired){
 const p=g.players[g.turn.seat];if(p.general?.versionKey!==version)return null;
 for(const t of g.players)if(t!==p&&t.life==="alive"&&t.hand.length)
  for(const a of p.hand)for(const b of t.hand){
   const ar=printed(g,p,a).rank,br=printed(g,t,b).rank;
   if((ar===br?"tie":ar>br?"win":"lose")===desired&&(desired==="win"||p.hand.length+Object.values(p.equipment).length>1))return {owner:p.seat,target:t.seat,a,b};
  }
 return null;
}
function run(seed,desired){
 let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]},planned=null,cancelled=false,done=false,privateSteps=0,restores=0,outcome=null,discard=null,compareAt=-1,prevented=[],expired=[],foreignDamage=[],postExpiryDamage=[],cues=0;
 for(let i=0;i<1800&&m.state.prompt;i++){
  const g=m.state,q=g.prompt,v=perspective(g,q.actor),before=project(g);
  assert.ok(!v.actions.some(a=>a.type==="activate"&&a.name===zhenfu),"unimplemented shield not manually offered");
  let a;const draft=v.candidates.findIndex(h=>h.versionKey===version);
  const tag=q.title==="势吓 · 选择拼点角色"?"target":q.title==="势吓 · 选择拼点手牌"?(g.qianCompare?.first===undefined?"owner":"peer"):"";
  if(g.draft&&draft>=0)a=v.actions[draft];
  else if(tag==="target"){
   if(!cancelled){a=v.actions.at(-1);cancelled=true;}
   else{const at=v.prompt.options.findIndex(o=>o.target===planned?.target);assert.ok(at>=0);a=v.actions[at];}
  }else if(tag==="owner"||tag==="peer"){
   const card=tag==="owner"?planned.a:planned.b,at=v.prompt.options.findIndex(o=>o.card===card);assert.ok(at>=0);a=v.actions[at];
   for(const other of g.players.filter(p=>p.seat!==q.actor)){
     const view=perspective(g,other.seat);assert.equal(view.prompt.title,"选择中");assert.equal(view.prompt.options.length,0);assert.equal(view.actions.length,0);
   }
   reject(m,{...a,actor:(q.actor+1)%g.players.length});reject(m,{...a,at:a.at-1});reject(m,{...a,index:9999});
   const recovered=restore(mode,encode(m));assert.deepEqual(recovered.state,g);assert.deepEqual(submit(recovered,a).state,submit(m,a).state);restores++;privateSteps++;
  }else if(!done&&v.actions.some(a=>a.type==="activate"&&a.name===key)){
    planned=pair(g,desired);if(planned)a=v.actions.find(a=>a.type==="activate"&&a.name===key);
  }
  if(!a&&done&&desired==="win"){
   const owner=planned.owner,source=planned.target;
   if(q.actor===source&&g.qianWards?.some(w=>w.owner===owner&&w.source===source)){
    a=v.actions.find(x=>x.type==="play"&&x.target===owner&&["杀","火杀","雷杀","决斗"].includes(x.as??g.scenario.cards[x.card].name));
   }
   if(!a&&q.actor===owner&&["evade","duel"].includes(q.kind)&&q.source===source&&g.qianWards?.some(w=>w.owner===owner&&w.source===source))
    a=v.actions.find(x=>x.type==="pass");
  }
  a??=chooseBotAction({...v,actions:v.actions.filter(x=>!(x.type==="activate"&&x.name===key))});
  try{m=submit(m,a);checkState(m.state);}catch(e){console.error("QIAN_ACTION "+JSON.stringify({seed,desired,i,actor:a.actor,kind:a.type,tag,error:String(e.message)}));throw e;}
  const next=project(m.state),events=m.state.events.filter(e=>e.seq>g.sequence);trace.moves.push({action:command(a),next});
  if(tag==="target"&&a.index===q.options.length-1){
   assert.equal(m.state.qianCompare,undefined);assert.ok(!m.state.turn.flags.includes(key));assert.equal(next.transfers.length,0);
   assert.ok(!events.some(e=>e.origin?.versionKey===version&&e.origin?.branchId==="compare"));
  }
  if(tag==="owner"){
   assert.equal(m.state.qianCompare.first,planned.a);assert.equal(next.transfers.length,0);
   assert.ok(!events.some(e=>e.type==="reveal")," first choice must not reveal");
  }
  if(tag==="peer"){
   assert.deepEqual(m.state.qianOutcome.cards,[planned.a,planned.b]);outcome=m.state.qianOutcome;
   const label=outcome.winner===null?"tie":outcome.winner===planned.owner?"win":"lose";assert.equal(label,desired);
   assert.deepEqual(events.filter(e=>e.type==="reveal").slice(0,2).map(e=>[e.actor,e.card]),[[planned.owner,planned.a],[planned.target,planned.b]]);
   assert.deepEqual(next.transfers.slice(0,4).map(x=>[x.id,x.src,x.dst]),[[planned.a,3+4*planned.owner,2],[planned.b,3+4*planned.target,2],[planned.a,2,1],[planned.b,2,1]]);
   if(desired==="win"){
    assert.ok(m.state.qianWards.some(w=>w.owner===planned.owner&&w.source===planned.target&&w.opened===g.turn.number));
    assert.equal(m.state.qianDiscard,undefined);
    assert.ok(!(m.state.qianLoss??[]).slice(g.qianLoss?.length??0).some(x=>x.card===planned.a||x.card===planned.b),"comparison is not discard");
   }else{
    const p=g.players[planned.owner],pool=[...p.hand.filter(x=>x!==planned.a),...Object.values(p.equipment)];
    discard=m.state.qianDiscard;assert.ok(discard,"remaining legal card must be randomly discarded");
    assert.equal(discard.card,pool[Math.floor(discard.after/4294967296*pool.length)]);assert.equal(discard.after,(Math.imul(1664525,discard.before)+1013904223)>>>0);
    assert.ok(next.transfers.some(x=>x.id===discard.card&&(x.src===3+4*planned.owner||x.src===4+4*planned.owner)&&x.dst===1));
    assert.ok((m.state.qianLoss??[]).slice(g.qianLoss?.length??0).some(x=>x.owner===planned.owner&&x.card===discard.card&&x.kind==="discard"));
    assert.ok(!(m.state.qianLoss??[]).slice(g.qianLoss?.length??0).some(x=>x.card===planned.a||x.card===planned.b),"comparison cards are not discard");
   }
   assert.ok(!events.some(e=>e.type==="damage"&&e.actor===planned.target&&e.source===planned.owner),"Qian does not copy Yang winner damage");
   compareAt=i;done=true;
  }
  for(const hit of m.state.qianPrevented??[]){
   assert.ok((g.qianWards??[]).some(w=>w.owner===hit.owner&&w.source===hit.source)||(m.state.qianWards??[]).some(w=>w.owner===hit.owner&&w.source===hit.source));
   assert.ok(events.some(e=>e.type==="skill"&&e.actor===hit.owner&&e.origin?.versionKey===version&&e.origin.branchId==="prevent"));
   assert.ok(!events.some(e=>e.type==="damage"&&e.actor===hit.owner&&e.source===hit.source),"protected source damage not committed");
   const recovered=restore(mode,encode(m));assert.deepEqual(recovered.state,m.state);
   prevented.push({...hit,at:i});
  }
  for(const w of m.state.qianExpired??[]){
   assert.equal(w.owner,planned.owner);assert.equal(w.source,planned.target);assert.ok(w.closed>w.opened);
   assert.ok(!m.state.qianWards.some(x=>x.owner===w.owner&&x.source===w.source));expired.push({...w,at:i});
  }
  if(done&&desired==="win")for(const e of events.filter(e=>e.type==="damage"&&e.actor===planned.owner)){
    if(e.source!==planned.target&&g.qianWards?.some(w=>w.owner===planned.owner&&w.source===planned.target))foreignDamage.push({at:i,source:e.source,amount:e.amount});
    if(e.source===planned.target&&expired.length)postExpiryDamage.push({at:i,source:e.source,amount:e.amount});
  }
  cues+=events.filter(e=>e.origin?.versionKey===version&&e.origin.branchId==="compare").length;
 }
 if(!done||m.state.result===null)return null;
 assert.ok(cancelled&&privateSteps===2&&restores===2&&cues===1);
 assert.deepEqual(restore(mode,encode(m)).state,m.state);
 return {trace,summary:{seed,desired,steps:trace.moves.length,compareAt,outcome,discard,prevented,expired,foreignDamage,postExpiryDamage,privateSteps,restores:restores+1,save:sha(encode(m)),trace:sha(JSON.stringify(trace)+"\n"),result:m.state.result}};
}
const summaries=[];
for(const desired of ["win","lose","tie"]){
 let found=null;
 for(let seed=0;seed<50&&!found;seed++){
  const r=run(seed,desired);
  if(r&&(desired!=="win"||r.summary.prevented.length>0&&r.summary.expired.length>0))found=r;
 }
 assert.ok(found,"no actual complete case for "+desired);
 writeFileSync(dir+"/"+desired+".ndjson",JSON.stringify(found.trace)+"\n");console.log("QIAN_REAL "+JSON.stringify(found.summary));summaries.push(found.summary);
}
console.log("QIAN_HOST "+JSON.stringify({games:summaries.length,steps:summaries.reduce((n,s)=>n+s.steps,0),scope:"Shixia actual single-pilot host only; Zhenfu not implemented, no independent Qian Lean proof"}));
