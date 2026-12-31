// Real portable tables play through normal submit/restore. Predicate hits
// and query expectations come from fixture inputs, never observed labels.
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import {checkState,encode,legalActions,newMatch,restore,snapshot,submit,trySubmit} from "../engine/index.ts";
import {matchMarkTrace} from "../engine/ruleset/marks.ts";
import {markOnce,mission,missionTable,own} from "./mission-scenario.mjs";

const observed=o=>o?.step?.label?.automatic?.note?.execute;
const answer=o=>o?.step?.label?.answer;
const key=(owner,id)=>({owner,id});
const input=(owner,hits=[],success=false,failure=false)=>({owner,window:{hits,success,failure}});
const fact=(actor,hits,success,failure)=>[input(actor,hits,success,failure),input(1-actor)];
const query={id:41,point:"@drawCount",bindTo:{skill:{name:"quest/visit"}},
  order:{layer:0,priority:0,later:false},requireAll:[own,{marked:{n:31}}],replace:{add:{n:1}},body:"skip"};
const noHit={not:{test:"plainTurn"}};
const clone=x=>JSON.parse(JSON.stringify(x));

function game(label,source,rounds,mixed=false){
  const plan={steps:source.steps.map(x=>x.id),sequential:source.order==="sequence",
    success:source.success.id,failure:source.failure.id,preferSuccess:source.precedence==="success"};
  const table=missionTable(source,mixed?[markOnce(40),query]:[]);
  let m=newMatch(table,123),restores=0;
  const segments=[],cuts=[],turns=[],queries=[];
  const capture=(before,turn)=>{
    const g=m.state;
    checkState(g);
    assert.equal(g.turn.number,turn+1,label);
    segments.push({before,after:g.ruleMarks,journal:g.journal});
    turns.push(turn);
  };
  const advance=(action,turn)=>{
    const before=m.state.ruleMarks;
    m=submit(m,action);
    capture(before,turn);
  };
  for(const [turn,row] of rounds.entries()){
    const from=segments.length;
    if(turn===0)capture([],turn);
    else advance(legalActions(m.state).find(a=>a.type==="end"),turn);
    for(const [owner,id,index] of row.answers??[]){
      const g=m.state;
      assert.equal(g.prompt.kind,"pick",label);
      assert.equal(g.prompt.actor,owner,label);
      const awaiting=key(owner,id);
      assert.deepEqual(g.prompt.options[0].steps[0].frame.key,awaiting,label);
      cuts.push({paused:true,closed:false,awaiting,view:snapshot(g)});
      const save=encode(m),choice=legalActions(g)[index];
      assert.equal(trySubmit(m,{...choice,actor:1-owner}).accepted,false,label);
      m=restore(table,save);
      restores++;
      assert.deepEqual(m.state,g,label);
      advance(choice,turn);
      assert.equal(trySubmit(m,choice).accepted,false,label);
    }
    assert.equal(m.state.prompt.kind,"play",label);
    cuts.push({paused:true,closed:true,awaiting:null,view:null});
    const answers=segments.slice(from).flatMap(s=>s.journal).flatMap(o=>answer(o)??[]);
    assert.deepEqual(answers,(row.answers??[]).map(([owner,id,i])=>({key:key(owner,id),yes:i===0})),label);
    const counts=segments.slice(from).flatMap(s=>s.journal).flatMap(o=>o?.query??[])
      .map(q=>[q.event.point,q.event.actor,q.event.amount,q.lo,q.hi,q.result]);
    assert.deepEqual(counts,mixed?[["@drawCount",turn%2,1,0,table.cards.length,row.draw]]:[],label);
    queries.push(...counts);
    if(mixed)assert.deepEqual(m.state.ruleMarks.filter(k=>k.id===40),[key(turn%2,40)],label);
  }
  const request={plan,windows:rounds.map(r=>r.inputs),pack:m.state.rules,
    seats:table.seats.length,cards:table.cards.length,segments};
  return {label,request,turns,cuts,queries,restores};
}

function matrix(){
  const rows=[];
  // Two independent step predicates and two terminal predicates. Reversing
  // declaration order changes neither their IDs nor the supplied hit set.
  for(const order of ["any","sequence"])for(const precedence of ["success","failure"])
    for(const reverse of [false,true])for(let mask=0;mask<16;mask++){
      const ids=reverse?[32,31]:[31,32];
      const hits=[31,32].filter((_,i)=>mask&(1<<i));
      const win=!!(mask&4),lose=!!(mask&8);
      const step=(id,enabled)=>({id,point:"prepare",when:enabled?own:noHit});
      const plan={order,precedence,steps:ids.map(id=>step(id,hits.includes(id))),
        success:{...step(33,win),body:"skip"},failure:{...step(34,lose),body:"skip"}};
      const label=[order,precedence,ids,mask].join("/");
      rows.push(game(label,plan,[{inputs:fact(0,hits,win,lose)}]));
    }
  return rows;
}

function shared(precedence){
  // Both owners are eligible in one window. On the second turn, the seat
  // order wraps to 1,0 and each terminal suspends before the next owner.
  const gate={point:"prepare",when:"plainTurn"};
  const terminal={...gate,body:{invoke:{body:{act:{effect:{draw:{who:"owner",n:1}}}}}}};
  const plan={order:"sequence",precedence,steps:[32,31].map(id=>({...gate,id})),
    success:{...terminal,id:33},failure:{...terminal,id:34,when:{turnIs:{n:2}}}};
  const id=precedence==="success"?33:34;
  const both=(first,tie)=>[first,1-first].map(owner=>input(owner,[31,32],true,tie));
  return game("shared/"+precedence,plan,[
    {inputs:both(0,false),draw:1},
    {inputs:both(1,true),answers:[[1,id,0],[0,id,1]],draw:2},
    {inputs:both(0,false),draw:2},
  ],true);
}

function separate(precedence){
  const source={...mission,precedence,steps:mission.steps.toReversed()};
  const owned=(actor,fail)=>fact(actor,[31,32],true,fail);
  return game("individual/"+precedence,source,[
    {inputs:owned(0,false),draw:1},{inputs:owned(1,false),draw:1},
    {inputs:owned(0,true),answers:precedence==="success"?[[0,33,1]]:[],draw:2},
    {inputs:owned(1,false),answers:[[1,33,0]],draw:2},
    {inputs:owned(0,false),draw:2},
  ],true);
}

function liveGuard(){
  // The second step's condition observes a write from the very same event.
  const source={...mission,order:"any",steps:[
    {point:"prepare",id:32,when:own},
    {point:"prepare",id:31,when:{all:{items:[own,{marked:{n:32}}]}}},
  ]};
  return game("live sibling guard",source,[
    {inputs:fact(0,[31,32],true,false),answers:[[0,33,0]],draw:2},
    {inputs:fact(1,[31,32],true,false),answers:[[1,33,1]],draw:2},
  ],true);
}

function controls(base){
  const rows=[];
  function change(label,index,edit,whole=false,replay=false,badSegment=true){
    const request=clone(base.request),s=request.segments[index];
    const i=s.journal.findIndex(o=>observed(o)?.effect?.mark);
    edit(s,i,request.segments);
    rows.push({label,request,negative:{whole,replay,bad:badSegment?index:-1}});
  }
  change("missing first write",0,(s,i)=>s.journal.splice(i,1));
  change("different owner",0,(s,i)=>observed(s.journal[i]).key.owner=1);
  change("absent owner",0,(s,i)=>observed(s.journal[i]).key.owner=2);
  change("foreign id",0,(s,i)=>observed(s.journal[i]).effect.mark.n=31);
  change("unknown writer",0,(s,i)=>{
    const step=observed(s.journal[i]);step.effect.mark.n=step.key.id=999;
  });
  change("fabricated opening",0,s=>s.journal[0].begin.initial.marks.push(key(1,31)));
  change("lost in output",0,(s,i)=>s.journal[i+1].output.view.marks=[]);
  change("foreign query mark",0,s=>s.journal.find(o=>o.query).query.view.marks.push(key(1,33)));
  change("replayed first turn",1,(s,i,xs)=>s.journal.unshift(...xs[0].journal));
  change("forgotten at suspension",1,s=>s.after.shift(),true,true);
  const last=base.request.segments.length-1;
  change("lost at final frame",last,s=>s.after.pop(),false,true);
  change("wrong final order",last,s=>s.after.reverse(),false,true);
  change("counted twice in final frame",last,s=>s.after.push(s.after.at(-1)),false,true);
  // Repeating an idempotent write changes no marks. The interpreter still
  // rejects that extra instruction as well as a spliced or fabricated reply.
  change("repeated instruction",0,(s,i)=>s.journal.splice(i,0,s.journal[i]),true,false,false);
  change("reply removed",2,s=>s.journal.shift(),true,false,false);
  change("reply repeated",2,s=>s.journal.unshift(s.journal[0]),true,false,false);
  change("reply changed",2,s=>answer(s.journal[0]).yes=false,true,false,false);
  change("wrong responder",2,s=>answer(s.journal[0]).key.owner=0,true,false,false);
  change("wrong query",0,s=>s.journal.find(o=>o.query).query.result=2,true,false,false);
  return rows;
}

function lean(rows){
  const run=(args,input)=>{
    const r=spawnSync(process.platform==="win32"?"lake.exe":"lake",args,{
      cwd:fileURLToPath(new URL("../formal/",import.meta.url)),input,encoding:"utf8",
      timeout:60_000,windowsHide:true,maxBuffer:64*1024*1024,
    });
    if(r.error)throw r.error;
    assert.equal(r.status,0,r.stderr+r.stdout.slice(-1000));
    return r.stdout;
  };
  run(["build","OpenSha.Mission","OpenSha.Ruleset.Replay"]);
  const input=rows.map(r=>JSON.stringify(r.request)).join("\n")+"\n";
  const output=run(["env","lean","-DautoImplicit=false","-DwarningAsError=true","--run","MissionChecks.lean"],input);
  const reports=output.trimEnd().split(/\r?\n/).map(line=>JSON.parse(line));
  assert.equal(reports.length,rows.length);
  return reports;
}

export function verifyMissionRuntime(){
  const first=shared("success");
  const games=[...matrix(),first,shared("failure"),separate("success"),separate("failure"),liveGuard()];
  const rejected=controls(first),rows=[...games,...rejected],reports=lean(rows);
  const stats={games:games.length,windows:0,ownerWindows:0,segments:0,writes:0,queries:0,restores:0,
    rejected:0,ledgerRejections:0,replayRejections:0};
  const mismatches=[];
  for(const [i,{label,request:r,negative,turns,cuts,queries,restores}] of rows.entries()){
    const result=reports[i],book=r.pack.rules,segments=r.segments;
    const journal=segments.flatMap(s=>s.journal);
    const actual=segments.map(s=>matchMarkTrace(book,r.seats,s.before,s.journal,s.after));
    const whole=matchMarkTrace(book,r.seats,[],journal,segments.at(-1).after);
    assert.deepEqual(actual,segments.map((_,n)=>n!==negative?.bad),label);
    if(result.checks.length!==actual.length||actual.some((ok,j)=>ok!==result.checks[j]))
      mismatches.push(label+" / segment ledgers");
    assert.equal(whole,negative?.whole??true,label);
    if(result.whole!==whole)mismatches.push(label+" / whole ledger");
    assert.equal(result.replay,negative?.replay??true,label);
    if(negative){
      assert.ok(!whole||actual.includes(false)||!result.replay,label);
      stats.rejected++;
      if(!whole||actual.includes(false))stats.ledgerRejections++;
      if(!result.replay)stats.replayRejections++;
      continue;
    }
    assert.deepEqual(result.cuts,cuts,label);
    const writes=r.windows.map(()=>[]);
    let held=[];
    for(const [j,s] of segments.entries()){
      for(const o of s.journal){
        const e=observed(o);
        if(!e?.effect?.mark||e.key.id===40)continue;
        assert.equal(e.key.id,e.effect.mark.n,label);
        writes[turns[j]].push(e.key);
      }
      if(turns[j]!==turns[j+1]){
        held=[...result.writes[turns[j]].toReversed(),...held];
        assert.deepEqual(s.after.filter(k=>k.id!==40),held,label);
      }
    }
    assert.deepEqual(writes,result.writes,label);
    stats.windows+=r.windows.length;
    stats.ownerWindows+=r.windows.flat().length;
    stats.segments+=segments.length;
    stats.writes+=writes.flat().length;
    stats.queries+=queries.length;
    stats.restores+=restores;
  }
  assert.deepEqual(mismatches,[],"runtime and Lean ledger results differ");
  return {...stats,mismatches:mismatches.length};
}

if(import.meta.main)console.log("MISSION_RUNTIME "+JSON.stringify(verifyMissionRuntime()));
