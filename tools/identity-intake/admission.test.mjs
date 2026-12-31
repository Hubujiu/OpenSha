import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {heroCatalog} from '../../content/hero-catalog.ts';
import {candidatePlan,selectCandidate} from '../skill-materials/programs.mjs';
import {installedCatalog} from '../../engine/skill-dsl/catalog.ts';
import {newMatch,submit,encode,restore} from '../../engine/match.ts';
import {perspective} from '../../engine/view.ts';
import {chooseBotAction} from '../../engine/bot.ts';
import {command,project,authorize} from '../../engine/kernel.ts';
import {installedIdentity} from '../../standard/unified-identity.ts';
import {compilePlan} from './compile.mjs';
import {verifyAdmission} from './admission.mjs';
import {reportedReceipt,physicalFrame} from './receipts.mjs';

// Unit fixtures exercise the boundary for installed-only audits, including
// legacy names, explicitly bound skills and a mixed library/history
// slot. The staged integration separately obtains real totals from Main.lean.
const source=await candidatePlan();
const files=[13406,1416,351].map(page=>JSON.stringify(
  selectCandidate(source,'--emit','msgs-'+page+'-classic'))+'\n');
const {artifacts,...manifest}=compilePlan(source,files);
const programs=JSON.parse(JSON.stringify(installedCatalog.heroes));
const slots=programs.flatMap(h=>h.skills);
const keys=[...new Set([...manifest.checks.map(h=>h.versionKey),...manifest.baseline])].slice(0,5);
const observation={source:manifest.source,versions:programs.length,initial:slots.length,
  witnesses:[],games:[{seed:7,keys,seats:[...keys].reverse(),steps:72,sha256:'a'.repeat(64),traceSha256:'b'.repeat(64)}],
  steps:72,negative:0,cold:3,
  commands:180,forged:19,lean:{games:1,steps:72,rejected:0}};

test('a physical receipt has exactly one payment form and no ignored fields',()=>{
  const common={point:'play',event:73,branch:'hp',target:2,price:0};
  const hp={...common,hp:1};
  const draw={point:'injured',event:9,branch:'draw',hit:7,amount:1,effect:10,target:3,cards:[23],attack:null};
  const attack={source:1,claimed:true,card:11};
  assert.equal(reportedReceipt(draw).outcome.injured.attack,null);
  assert.deepEqual(reportedReceipt({...draw,attack}).outcome.injured.attack,attack);
  assert.deepEqual(reportedReceipt(hp),{
    event:73,branch:'hp',outcome:{health:{target:2,price:0,hp:1}},
  });
  for(const malformed of [
    common,{...hp,card:34},{...hp,cards:[]},{...hp,helper:4},
    {...draw,attack:{...attack,extra:1}},{...draw,attack:{source:1,card:11}},
    {...hp,point:'unobserved'},{point:'recruit',branch:'',event:1,effect:2,helper:4,need:'evade',cards:[9]},
    {point:'retrial',event:40,branch:'retrial',card:9,zone:'hand'},
  ])assert.throws(()=>reportedReceipt(malformed),/receipt|evidence contract/);
});

test('extract the last damage per seat in the same turn, independent of later payments',()=>{
  const row=(turn,...changes)=>({action:{stamp:turn},next:{
    turn,draw:[1],discard:[2],transfers:[],people:changes.map(changes=>({changes})),
  }});
  const damage=amount=>({kind:0,amount});
  const input=[row(5,[damage(5)],[damage(3)]),row(6,[damage(1),damage(2)],[]),
    row(6,[{kind:1,amount:1}],[]),row(6,[],[damage(4)])];
  input[2].next.transfers=[{id:11,src:7,dst:2,bottom:false}];
  const f=physicalFrame(input,3);
  assert.deepEqual(f.people.map(p=>p.damage),[2,null]);
  assert.deepEqual(f.people.map(p=>p.priorChanges),[[{kind:1,amount:1}],[]]);
  assert.deepEqual(f.priorTransfers,input[2].next.transfers);
  assert.deepEqual(f.people.map(p=>p.changes),[[],[damage(4)]]);
  assert.equal(f.pile,2);
  assert.deepEqual(f.recent.map(a=>a.stamp),[6,6,5]);
});

function installedTrial(t){
  const directory=mkdtempSync(resolve(tmpdir(),'opensha-installed-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  const path=resolve(directory,'accepted.ndjson'),table=installedIdentity(keys),seed=7;
  const digest=line=>createHash('sha256').update(line).digest('hex');
  const report=structuredClone(observation);
  report.commands=report.cold=0;
  let match=newMatch(table,seed);
  const trace={initial:project(match.state),moves:[],menus:[]};
  function cold(){
    const text=encode(match);
    match=restore(table,text);
    assert.equal(encode(match),text);
    report.cold++;
  }
  cold();
  while(match.state.prompt&&trace.moves.length<3000){
    const view=perspective(match.state,match.state.prompt.actor);
    const frame=project(match.state);
    for(const action of view.actions)authorize(frame,command(action));
    report.commands+=view.actions.length;
    trace.menus.push(view.actions.map(command));
    const chosen=chooseBotAction(view);
    match=submit(match,chosen);
    trace.moves.push({action:command(chosen),next:project(match.state)});
    if(trace.moves.length===5)cold();
  }
  assert(match.state.result);
  cold();
  const line=JSON.stringify(trace);
  report.steps=report.lean.steps=trace.moves.length;
  report.lean.commands=report.commands;
  report.games=[{seed,keys,steps:report.steps,commands:report.commands,seats:match.state.players.map(p=>p.general.versionKey),
    sha256:digest(encode(match)),traceSha256:digest(line)}];
  writeFileSync(path,line+'\n');
  return {path,report,trace};
}

test('installed-only review preserves every entry and requires a complete group witness',t=>{
  assert(artifacts);
  assert.equal(manifest.additions.length,0);
  assert.deepEqual(manifest.checks.map(c=>c.versionKey),[351,1416,13406].map(p=>'msgs-'+p+'-classic'));
  const {path,report,trace}=installedTrial(t);
  assert.throws(()=>verifyAdmission(manifest,programs,report),/absolute accepted/);
  const changed=structuredClone(report);
  changed.games[0].traceSha256='0'.repeat(64);
  assert.throws(()=>verifyAdmission(manifest,programs,changed,path),/Changed accepted replay/);
  const {negativeControls,...actual}=verifyAdmission(manifest,programs,report,path);
  assert.deepEqual(actual,{schema:1,baseline:programs.length,requested:3,additions:0,installed:programs.length,
    initial:slots.length,rules:slots.flatMap(s=>s.programs).length,games:1,steps:report.steps,rejected:0,witnesses:0});
  assert(negativeControls>=39);
  const executable=fileURLToPath(new URL('../../formal/.lake/build/bin/rules'+
    (process.platform==='win32'?'.exe':''),import.meta.url));
  function replay(){
    const result=spawnSync(executable,['menus',path],{encoding:'utf8',windowsHide:true});
    if(result.error)throw result.error;
    return result;
  }
  const valid=replay();
  assert.equal(valid.status,0,valid.stderr);
  assert.equal(valid.stdout.trim().split(/\r?\n/).at(-1),'Lean matched '+report.commands+' legal commands.');

  // Leave the submitted command untouched and delete an otherwise legal
  // card. The remaining commands are individually authorized.
  for(const kind of [2,6]){
    const changed=structuredClone(trace);
    const other=(a,i)=>a.kind===kind&&JSON.stringify(a)!==JSON.stringify(trace.moves[i].action);
    const i=changed.menus.findIndex((xs,i)=>xs.some(a=>other(a,i)));
    assert(i>4,'Missing card alternative of kind '+kind);
    const xs=changed.menus[i];
    xs.splice(xs.findIndex(a=>other(a,i)),1);
    writeFileSync(path,JSON.stringify(changed)+'\n');
    const rejected=replay();
    assert.equal(rejected.status,1);
    assert.equal(rejected.stderr.trim(),'OpenSha: game 1: invalid public menu at revision '+i);
  }
  // Recompute the line digest so the projection checks the menus too.
  for(const [edit,message] of [
    [r=>delete r.menus,/Missing replay menus/],
    [r=>r.menus.pop(),/Missing replay menus/],
    [r=>r.menus[0]=[],/Empty replay menu/],
    [r=>r.menus[0][0].actor++,/issuer or revision/],
    [r=>r.menus[1][0].stamp++,/issuer or revision/],
    [r=>r.menus[2].push(r.menus[2][0]),/Repeated menu/],
    [r=>r.menus[3][0].choice++,/Selected command/],
    [r=>r.menus[4].push({...r.menus[4][0],choice:1}),/per-game command count/],
  ]){
    const copy=structuredClone(trace);
    edit(copy);
    const line=JSON.stringify(copy),entry=structuredClone(report);
    entry.games[0].traceSha256=createHash('sha256').update(line).digest('hex');
    writeFileSync(path,line+'\n');
    assert.throws(()=>verifyAdmission(manifest,programs,entry,path),message);
  }
  writeFileSync(path,'');
  assert.throws(()=>verifyAdmission(manifest,programs,report,path),/Missing accepted replay/);
});

test('fail closed before projection on ambiguous or malformed catalog rows',()=>{
  for(const edit of [
    a=>a[0].skills[0].reference.derived=false,
    a=>a[0].skills[0].programs[0].eligible=true,
    a=>a[0].profile.revision=null,
  ]){
    const changed=structuredClone(programs);
    edit(changed);
    assert.throws(()=>verifyAdmission(manifest,changed,observation),/catalog fields|explicit revision/);
  }
  const partial=structuredClone(manifest);
  partial.checks[0].evidence.pop();
  assert.throws(()=>verifyAdmission(partial,programs,observation),/submitted slots/);
});

test('trace projection binds draft commands, roles, seats and per-game totals',t=>{
  const directory=mkdtempSync(resolve(tmpdir(),'opensha-admission-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  const path=resolve(directory,'accepted.ndjson');
  const names=observation.games[0].seats.map(key=>{
    const {general}=heroCatalog.find(h=>h.versionKey===key);
    return general.versionKey??general.name;
  });
  const pile=()=>Array.from({length:162},(_,i)=>i);
  const frame=n=>({
    revision:n,first:0,actor:n%5,turn:n<5?0:1,owner:0,result:n===72?1:0,
    prompt:n<5?1:3,count:n<5?1:0,pool:n<5?names.map(name=>[name]):[],
    draw:n<5?pile():[],initialOrder:n===5?pile().reverse():[],
    people:names.map((name,i)=>({role:[0,1,3,2,2][i],general:i<n?name:''})),
  });
  const record={initial:frame(0),moves:Array.from({length:72},(_,i)=>({
    action:{actor:i%5,choice:0,stamp:i,kind:0,name:'',costs:[],targets:[]},next:frame(i+1),
  }))};
  for(const [alter,message] of [
    [r=>r.moves.pop(),/per-game move count/],
    [r=>r.initial.pool[0][0]=observation.games[0].seats[0],/opening candidates/],
    [r=>r.initial.people[1].general=names[1],/Preselected/],
    [r=>r.initial.first=1,/opening state/],
    [r=>r.moves[1].action.actor=0,/Repeated draft/],
    [r=>r.moves[1].action.choice=1,/draft choice/],
    [r=>r.moves[1].action.actor=2,/draft command/],
    [r=>r.moves[2].action.kind=2,/draft command/],
    [r=>r.moves[3].action.costs.push(1),/draft command/],
    [r=>r.moves[2].next.prompt=2,/draft prompt/],
    [r=>r.moves[2].next.pool.reverse(),/candidate rows/],
    [r=>r.moves[3].next.initialOrder=pile(),/Premature deal/],
    [r=>r.moves[3].next.draw.reverse(),/draft pile/],
    [r=>r.moves[4].next.initialOrder.pop(),/initial pile/],
    [r=>r.moves[4].next.owner=1,/first turn/],
    [r=>r.moves[5].next.prompt=1,/Reopened draft/],
    [r=>r.moves[4].next.pool=r.initial.pool,/candidate rows/],
    [r=>r.moves[10].next.first=3,/first seat/],
    [r=>r.moves[10].next.people[2].role=1,/replay roles/],
    [r=>r.moves[9].action.stamp=8,/command stamp/],
    [r=>r.moves[24].next.result=1,/Wrong end/],
    [r=>r.moves.at(-1).next.result=0,/Wrong end/],
    [r=>r.moves[2].next.people[4].general=names[4],/replay seats/],
    [r=>r.moves.at(-1).next.people.reverse(),/replay seats/],
  ]){
    const changed=structuredClone(record);
    alter(changed);
    writeFileSync(path,JSON.stringify(changed)+'\n');
    assert.throws(()=>verifyAdmission(manifest,programs,observation,path),message);
  }
});
