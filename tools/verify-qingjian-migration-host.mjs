import {legacyFrame,legacyTranscript} from "./legacy-replay.mjs";
// Host-only migration check: exact same #68 real replay loop and mutations.
// Does not compile or invoke Lean. The original verifier remains untouched.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createHash} from "node:crypto";
import {newMatch,submit,trySubmit,legalActions,perspective,chooseBotAction,encode,restore,checkState} from "../engine/index.ts";
import {project,command,certify} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {pilotSpeech} from "../ui/hero-voice.ts";
const mode=pilotIdentity(5,"msgs-13676-classic"),hash=x=>createHash("sha256").update(x).digest("hex");
import {legacyStockIdentity} from "../engine/legacy-stock-save.ts";
import {legacyStockMigration} from "../content/legacy-stock-pack.ts";

// The original #68 transcript predates the extra stock rule and receipt
// windows. Verify the current transition first, then reproduce the precise
// historical byte order. Never regenerate the expected hashes in this test.
const frozen="yizan longyuan returns pangCost tag shown spent blocked range cost raidCard hit settled added candidates extra boost banned slash dodges aims".split(" ");
const extension=p=>Object.fromEntries(Object.entries(p).filter(([k])=>!frozen.includes(k)&&k!=="applied"));
const fresh=legacyFrame(project(newMatch(mode,0).state));
function previousFrame(frame){
  const {counterWindow,refund,pilot,decisionBranch,decisionTarget,...other}=frame;
  assert.deepEqual(extension(pilot),extension(fresh.pilot));
  assert.deepEqual(other.book,[...legacyStockMigration.source.rules,...legacyStockMigration.addedRules]);
  other.book=legacyStockMigration.source.rules; // original seq object order (rest, first)
  assert.equal(decisionBranch,"");assert.equal(decisionTarget,0);
  if(frame.people.some(p=>p.general==="msgs-13676-classic")){
    assert(Array.isArray(pilot.applied));
    assert.equal(pilot.applied.length,frame.people.flatMap(p=>p.changes.filter(d=>d.kind===0)).length);
    assert(Number.isSafeInteger(counterWindow.clock));
  }else{
    assert.equal(pilot.applied,undefined);
    assert.deepEqual(counterWindow,{clock:0,rng:0,menu:[],pending:[],steps:[]});
  }
  const {program,owner,anchor,...qing}=refund;
  assert.equal(program,owner?2700001:0);
  if(owner)assert.equal(frame.people[owner-1].general,"msgs-13676-classic");
  assert.equal(!!anchor,!!qing.initial);
  return {qing,pilot:Object.fromEntries(frozen.map(key=>{
    assert(Object.hasOwn(pilot,key));return [key,pilot[key]];
  })),rongBranch:decisionBranch,rongTarget:decisionTarget,...other};
}
function previousSave(m){
  const now=JSON.parse(encode(m)),rules=legacyStockIdentity(mode,m.state.rules,now.version);
  assert.ok(rules&&rules!==now.rules);
  const text=JSON.stringify({...now,rules});
  const restored=restore(mode,text);
  assert.equal(encode(restored),encode(m));
  assert.deepEqual(restored.state,m.state);
  return hash(text);
}
const run=(trace,seed,kind="real")=>{
 const raw=JSON.stringify(trace)+"\n";let prior=trace.initial,rejection="";
 try{for(const m of trace.moves){certify(prior,m.next,m.action);prior=m.next;}}catch(e){rejection=String(e);}
 assert.equal(!rejection,kind==="real",kind+" "+rejection);
 const historical=legacyTranscript(trace);
 const previous={initial:previousFrame(historical.initial),
   moves:historical.moves.map(({action,next})=>({action,next:previousFrame(next)}))};
 return {sha:hash(JSON.stringify(previous)+"\n"),currentSha:hash(raw),host:rejection||"Host accepted complete real match"};
};
const results=[],negatives=[];
for(const [seed,decline] of [[0,false],[8,false],[1,true],[11,false]]){
 let m=newMatch(mode,seed),trace={initial:project(m.state),moves:[]},seen=[],stats={accepted:0,declined:0,self:0,other:0,multi:0,repeated:0,crossRound:0,restore:0,stale:0};
 const voice=pilotSpeech(),routes={ganglie:0,qingjian:0,intro:0,death:0,result:0,allStale:0,allForeign:0};voice.reset("xia-"+seed,0);
 while(m.state.prompt&&trace.moves.length<1500){
  const g=m.state,q=g.prompt,b=g.discardBatch,v=perspective(g,q.actor),actions=legalActions(g);
  const i=q.kind==="draft"?v.candidates.findIndex(c=>c.versionKey==="msgs-13676-classic"):-1;
  const a=i>=0?actions[i]:b?.pending?actions[decline?1:0]:chooseBotAction(v);
  if(b?.pending){
   const id=b.pending.batch.cards[0];assert.equal(b.initialOwed,1);assert.equal(b.discarded.length,1);assert.ok(g.discardPile.includes(id));
   assert.equal(perspective(g,(q.actor+1)%g.players.length).actions.length,0);
   m=restore(mode,encode(m));assert.deepEqual(m.state,g);stats.restore++;
  }
  const original=JSON.stringify(m.state);const stale=trySubmit(m,{...a,at:a.at-1}),foreign=trySubmit(m,{...a,actor:(a.actor+1)%g.players.length});
  assert.ok(!stale.accepted&&!foreign.accepted&&stale.match===m&&foreign.match===m&&JSON.stringify(m.state)===original);routes.allStale++;routes.allForeign++;
  m=submit(m,a);checkState(m.state);
  const viewer=m.state.players.find(p=>p.general?.versionKey==="msgs-13676-classic")?.seat??0,observed=voice.observe(perspective(m.state,viewer),g.sequence);
  for(const e of m.state.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin?.versionKey==="msgs-13676-classic")){
   assert.ok(observed.some(r=>r.seq===e.seq&&r.address.kind==="skill"&&r.address.skillId===e.origin.skillId&&r.address.sourceId==="printed"&&r.address.branchId===e.origin.branchId),"exact committed voice address absent");
   if(e.origin.skillId==="sk-13702")routes.ganglie++;else if(e.origin.skillId==="sk-13704")routes.qingjian++;else throw Error("unexpected skill ID");
  }
  for(const e of observed.filter(e=>e.address.versionKey==="msgs-13676-classic")){if(e.address.kind==="intro")routes.intro++;else if(e.address.kind==="death")routes.death++;else if(["win","loss","draw"].includes(e.address.kind))routes.result++;}
  assert.ok(!voice.take());assert.equal(voice.observe(perspective(m.state,viewer),g.sequence).length,0);
  if(b?.pending){
   const id=b.pending.batch.cards[0];assert.equal(trySubmit(m,a).accepted,false);stats.stale++;
   if(decline){stats.declined++;assert.ok(!m.state.transfers.some(x=>x.src===1&&x.id===id&&x.dst===3+4*b.actor));}
   else{
    const self=b.actor===q.actor;stats.accepted++;stats[self?"self":"other"]++;
    assert.deepEqual(m.state.transfers[0],{id,src:1,dst:3+4*b.actor,bottom:false});
    assert.equal(m.state.prompt.kind,"discard");assert.equal(m.state.prompt.count,self?2:1);
    assert.ok(project(m.state).refund.used.includes(b.actor));assert.ok(!project(m.state).refund.eligible);
    if(seen.some(x=>x.actor===b.actor&&x.round!==g.turn.round))stats.crossRound++;
    seen.push({actor:b.actor,round:g.turn.round});
   }
   const restored=restore(mode,encode(m));assert.deepEqual(restored.state,m.state);m=restored;stats.restore++;
  }
  if(q.kind==="discard"&&q.count===1&&b&&b.initialOwed>1&&b.eligible.length){stats.multi++;assert.ok(!m.state.discardBatch?.pending);}
  if(q.kind==="discard"&&q.count===1&&b&&project(g).refund.used.includes(q.actor)){stats.repeated++;assert.ok(!m.state.discardBatch?.pending);}
  trace.moves.push({action:command(a),next:project(m.state)});
 }
 assert.ok(m.state.result);assert.equal(encode(restore(mode,encode(m))),encode(m));
 const positive=run(trace,seed);results.push({seed,steps:trace.moves.length,winner:m.state.result,saveSHA:previousSave(m),currentSaveSHA:hash(encode(m)),...stats,...positive,routes});
 if(seed===0){
  const j=trace.moves.findIndex(x=>x.next.refund.card>0),k=j+1;
  assert.ok(j>=0&&trace.moves[k].action.choice===0);
  const mutate=(kind,fn)=>{const t=structuredClone(trace);fn(t);negatives.push({kind,...run(t,seed,kind)});};
  mutate("forged-return-card",t=>t.moves[j].next.refund.card=t.moves[j].next.refund.card%162+1);
  mutate("fake-initial-batch",t=>t.moves[j-1].next.refund.initial=2);
  mutate("forgotten-recipient",t=>t.moves[k].next.refund.used=[]);
  mutate("duplicate-usage",t=>t.moves[k].next.refund.used.push(t.moves[k].next.owner));
  mutate("forged-recipient",t=>t.moves[k].next.transfers[0].dst=3+4*((t.moves[k].next.owner+1)%5));
  mutate("decline-with-return",t=>t.moves[k].action.choice=1);
  mutate("false-last-click",t=>{const i=t.moves.findIndex((x,i)=>i>0&&t.moves[i-1].next.refund.initial>1&&t.moves[i-1].next.prompt===4&&t.moves[i-1].next.count===1);assert.ok(i>=0);t.moves[i-1].next.refund.initial=1;});
 }
}
assert.ok(results.find(x=>x.seed===0).other>0&&results.find(x=>x.seed===0).multi>0&&results.find(x=>x.seed===0).repeated>0);
assert.ok(results.find(x=>x.seed===8).self>0&&results.find(x=>x.seed===1).declined>0&&results.find(x=>x.seed===11).crossRound>0);
const original=JSON.parse(readFileSync("docs/tasks/hero-bundles/Qingjian-compulsory-evidence.json","utf8"));
for(const r of results){const p=original.results.find(x=>x.seed===r.seed);assert.ok(p);for(const k of Object.keys(p).filter(k=>k!=="lean"))assert.equal(r[k],p[k],`seed ${r.seed} ${k}`);}
for(const r of negatives){const p=original.negatives.find(x=>x.kind===r.kind);assert.ok(p);assert.equal(r.sha,p.sha,r.kind+" exact mutation");}
console.log(JSON.stringify({mode:"host-only, no new Lean result",exactSource:"8f5aaa04243b0adf2a0984d76c307d5eb45b95cb",results,negatives}));
