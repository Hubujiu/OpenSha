import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
import {poolKeys} from "../content/identity-pool.ts";
import {heroScenarioById,unifiedIdentity} from "../standard/unified-identity.ts";
import {newMatch,submit,restore,encode} from "../engine/match.ts";
import {command,project,authorize,certify} from "../engine/kernel.ts";
import {checkState} from "../engine/invariants.ts";
import {chooseBotAction} from "../engine/bot.ts";
import {perspective} from "../engine/view.ts";

const root=fileURLToPath(new URL("../",import.meta.url));
const work=resolve(root,".nsh/verify/mixed");
const lean=resolve(root,"formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""));
const proof=process.argv.includes("--proof");
const regressions=process.argv.includes("--regressions");
const full=unifiedIdentity();
const stats={games:0,moves:0,coldRestores:0,heroPairs:0,legalCommands:0,leanGames:0,negativeChecks:0};
const pairs=new Set(),seen=new Set();
const rng=x=>(Math.imul(1664525,x)+1013904223)>>>0;

function eachPair(xs,accept){
  for(let i=0;i<xs.length;i++)for(let j=i+1;j<xs.length;j++)accept(xs[i],xs[j]);
}

// Rotating a block around the catalog covers every pair at each distance
// within the block. Choose blocks by uncovered distances, not hero identity.
// Every rotation also puts each version at the same frequency in the matrix.
function* coveringBlocks(n){
  const missing=new Set(Array.from({length:Math.floor(n/2)},(_,i)=>i+1));
  let r=307;
  while(missing.size){
    let best=[],covered=new Set();
    for(let trial=0;trial<12000 && covered.size<Math.min(10,missing.size);trial++){
      const x=new Set([0]);
      if(trial===0)x.add(missing.values().next().value);
      while(x.size<5)x.add((r=rng(r))%n);
      const next=new Set();
      eachPair([...x],(a,b)=>{
        const d=Math.abs(a-b),k=Math.min(d,n-d);
        if(missing.has(k))next.add(k);
      });
      if(next.size>covered.size){best=[...x];covered=next}
    }
    assert(covered.size>0);
    for(const k of covered)missing.delete(k);
    for(let i=0;i<n;i++)yield best.map(x=>(x+i)%n);
  }
}

// Seed 324 lost a turn restriction too early in the Lean replay. Lock the
// first failing boundary and both its suspended and resumed continuations.
// A malformed wire or a different failure is not an acceptable rejection.
function checkClosingRestriction(history){
  const rows=history.moves.slice(78,83);
  assert.deepEqual(rows.map(({next:s})=>[s.revision,s.turn,s.pilot.tag,s.pilot.blocked]),[
    [79,9,"",true],[80,9,"guoReturn",true],[81,9,"guoUse",true],[82,9,"show",true],[83,10,"",false],
  ]);
  for(const {action,next} of rows){
    const previous=history.moves[next.revision-2].next;
    const bad={...next,pilot:{...next.pilot,blocked:!next.pilot.blocked}};
    certify(previous,next,action);
    assert.throws(()=>certify(previous,bad,action),/restriction/);
    const file=resolve(work,"324-reject-"+next.revision+".ndjson");
    const moves=[...history.moves.slice(0,next.revision-1),{action,next:bad}];
    writeFileSync(file,JSON.stringify({initial:history.initial,moves})+"\n");
    const result=spawnSync(lean,["prefix",file],{encoding:"utf8"});
    if(result.error)throw result.error;
    assert.equal(result.status,1,result.stdout);
    assert.match(result.stderr,/invalid pilot continuation/);
    stats.negativeChecks++;
  }
}

function play(scenario,seed,varied=false,trace=false,cold=false){
  let match=newMatch(scenario,seed),r=seed+888;
  const history=trace?{initial:project(match.state),moves:[]}:null;
  try {
    while(match.state.prompt&&match.state.revision<3000){
      const g=match.state;
      checkState(g);
      const view=perspective(g,g.prompt.actor);
      const frame=project(g);
      for(const a of view.actions){authorize(frame,command(a));stats.legalCommands++}
      let a=chooseBotAction(view);
      if(varied&&(r=rng(r))%5===0)a=view.actions[(r>>>8)%view.actions.length];
      match=submit(match,a);
      if(history)history.moves.push({action:command(a),next:project(match.state)});
      if(cold&&match.state.revision===12){
        const text=encode(match),copy=restore(heroScenarioById(scenario.id),text);
        assert.deepEqual(project(copy.state),project(match.state));
        assert.equal(encode(copy),text);
        match=copy;
        stats.coldRestores++;
      }
    }
    checkState(match.state);
    assert(match.state.result);
    const ids=match.state.players.map(p=>p.general.versionKey);
    assert.equal(new Set(ids).size,5);
    for(const key of ids)seen.add(key);
    eachPair(ids,(a,b)=>pairs.add([a,b].sort().join("/")));
    stats.games++;stats.moves+=match.state.revision;
    if(trace){
      mkdirSync(work,{recursive:true});
      const file=resolve(work,seed+".ndjson");
      writeFileSync(file,JSON.stringify(history)+"\n");
      const result=spawnSync(lean,["verify",file],{encoding:"utf8"});
      if(result.error)throw result.error;
      assert.equal(result.status,0,result.stderr+" "+result.stdout);
      assert.match(result.stdout,/Lean accepted 1 complete match/);
      stats.leanGames++;
      if(seed===324 && scenario===full)checkClosingRestriction(history);
    }
  }catch(e){
    const g=match.state;
    throw new Error(JSON.stringify({seed,varied,revision:g.revision,versions:scenario===full?"all":scenario.identity.generals.map(h=>h.versionKey),
      heroes:g.players.map(p=>p.general?.name),prompt:g.prompt?.kind,title:g.prompt?.title})+" "+e.message,{cause:e});
  }
}

if(proof||regressions){
  // Real regressions involving cross-turn transitions, nested offers, payment,
  // donation, face-down turns, damage redirection and card provenance.
  const ordinary=[14,124,218,269,324,371,402,441,475,518,555,640,720,808,817,834,957,1138,1151,1215,1269,2173,2266,2396,2934,3339];
  const varied=[4413,4546,5279,5470,6356];
  const seeds=process.argv.filter(n=>/^\d+$/.test(n)).map(Number);
  for(const seed of seeds.length?seeds:[...ordinary,...varied]){
    play(full,seed,varied.includes(seed),proof,true);
  }
  if(!seeds.length)for(const n of [5,10,15])play(unifiedIdentity(poolKeys.slice(0,n)),n+20000,false,proof,true);
}else{
  for(const [index,block] of [...coveringBlocks(poolKeys.length)].entries()){
    const scenario=unifiedIdentity(block.map(i=>poolKeys[i]));
    assert.deepEqual(heroScenarioById(scenario.id),scenario);
    play(scenario,index+10000,index%2===1,false,index%9===0);
  }
  assert.equal(seen.size,poolKeys.length);
  assert.equal(pairs.size,poolKeys.length*(poolKeys.length-1)/2);
}
stats.heroPairs=pairs.size;
console.log("MIXED_IDENTITY "+JSON.stringify(stats));
