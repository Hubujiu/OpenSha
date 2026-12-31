// Exercise the paid-suit continuation under an interrupting judgment,
// damage, material claim and optional meter debit. No state is injected.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {newMatch,submit,restore,encode} from '../engine/index.ts';
import {project,command,certify} from '../engine/kernel.ts';
import {claimMatches,creditProgress} from '../engine/atomic/claim-check.ts';
import {pilotIdentity} from '../standard/hero-pilot.ts';
import {mouCao} from '../tests/h4b-mou-cao-data.ts';
import {mouCaoDecision} from '../tests/h4b-mou-cao-policy.ts';

const dir='.nsh/verify/claim-credits';
mkdirSync(dir,{recursive:true});
const runner='formal/.lake/build/bin/rules'+(process.platform==='win32'?'.exe':'');
const scenario=pilotIdentity(5,mouCao.versionKey);
const summary={games:0,steps:0,cold:0,rejected:0};
function check(trace,label,reject=false){
  const file=dir+'/'+label+'.ndjson';
  writeFileSync(file,JSON.stringify(trace)+'\n');
  const r=spawnSync(runner,[reject?'prefix':'verify',file],{encoding:'utf8'});
  if(r.error)throw r.error;
  if(reject){
    assert.equal(r.status,1,label+' '+r.stderr);
    assert.match(r.stderr,/invalid damage claim or suit payment/,label+' '+r.stderr);
    summary.rejected++;
  }else{
    assert.equal(r.status,0,r.stderr);
    assert.match(r.stdout,/Lean accepted 1 complete match/);
  }
}

function play(seed,meter,cold){
  let match=newMatch(scenario,seed),pending=0;
  const trace={initial:project(match.state),moves:[]};
  while(match.state.prompt&&trace.moves.length<3000){
    const g=match.state,before=project(g),a=mouCaoDecision(g,meter,true,true);
    match=submit(match,a);
    const next=project(match.state);
    trace.moves.push({action:command(a),next});
    pending=creditProgress(before,next,pending);
    assert(pending>=0);
    if(cold.includes(next.revision)){
      const save=encode(match);
      match=restore(scenario,save);
      assert.equal(encode(match),save);
      assert.deepEqual(project(match.state),next);
      summary.cold++;
    }
  }
  assert(match.state.result);
  assert.equal(pending,0);
  check(trace,'accepted-'+seed);
  summary.games++;
  summary.steps+=trace.moves.length;
  return trace;
}

const nested=play(0,1,[40,42,43,44,45,46,47,48,80,81]);
const lord=play(1,2,[6,63,64]);
const state=(trace,n)=>trace.moves[n-1].next;
const ballot=(trace,n)=>state(trace,n).pilot.claimLedger.window;
const seat=(trace,n)=>state(trace,n).pilot.claimLedger.seats[0];
assert.deepEqual([40,41,42,43,44,45,46,47,48].map(n=>ballot(nested,n)?.stage??''),
  ['pay','inspect','suit','','','reclaim','debit','credit','']);
assert.deepEqual([45,46,47,48].map(n=>seat(nested,n).meter),[1,1,0,1]);
assert.deepEqual(ballot(nested,80).cards,[38]);
assert.deepEqual(state(nested,81).transfers.map(m=>m.id),[38,54,106]);
assert.deepEqual(ballot(lord,63).hit,{source:3,target:0,amount:1});
assert.deepEqual(state(lord,64).pilot.applied.map(d=>[d.source,d.target,d.amount]),[[3,1,1]]);

function reject(trace,revision,name,edit,history=false){
  const copy=structuredClone({initial:trace.initial,moves:trace.moves.slice(0,revision)});
  edit(copy);
  const previous=state(copy,revision-1),{action,next}=copy.moves.at(-1);
  if(history){
    let pending=0,s=copy.initial;
    for(const {next:t} of copy.moves){
      assert(pending>=0);
      pending=creditProgress(s,t,pending);
      s=t;
    }
    assert.equal(pending,-1,name);
  }else{
    assert.equal(claimMatches(previous,next,action),false,name);
    assert.throws(()=>certify(previous,next,action),/damage claims, suit comparison or redirect/,name);
  }
  check(copy,name,true);
}

// Every substituted window comes from a real legal menu with the same
// owner. Only the previous commitment distinguishes the continuations.
function replace(f,w){
  f.pilot.claimLedger.window=structuredClone(w);
  f.pilot.tag='claim-'+w.stage;
  f.count=w.choices.length+Number(['credit','debit'].includes(w.stage));
}
for(const rev of [41,42,47]){
  const w=ballot(nested,rev);
  reject(nested,40,'unearned-'+w.stage,copy=>replace(state(copy,40),w));
}
reject(lord,6,'unearned-debit',copy=>replace(state(copy,6),
  {...ballot(nested,46),owner:state(copy,6).actor}));
reject(nested,80,'missing-material',copy=>{
  const l=state(copy,80).pilot.claimLedger;
  for(const r of [l.window,l.created[0],l.pending[0]])r.cards=[];
});
reject(nested,81,'unreported-return',copy=>{
  const l=state(copy,80).pilot.claimLedger;
  for(const r of [l.window,l.created[0],l.pending[0]])r.cards=[];
});
reject(lord,63,'detached-interruption',copy=>ballot(copy,63).hit.amount++);
reject(lord,64,'changed-delegation',copy=>{
  ballot(copy,63).hit.amount=99;
  state(copy,63).pilot.interruptions.find(r=>r.route==='redirect').amount=99;
});
function drop(f){
  f.pilot.claimLedger.window=null;
  f.pilot.tag='';
  f.count=0;
  f.prompt=3;
}
reject(nested,46,'lost-debit',copy=>drop(state(copy,46)));
reject(nested,47,'lost-credit-after-interruption',copy=>drop(state(copy,47)),true);
assert.equal(summary.rejected,10);
assert.equal(summary.cold,13);
console.log('CLAIM_CREDITS '+JSON.stringify(summary));
