// Focused historical #39 audit. Keep private replay data out of the report.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {isDeepStrictEqual} from "node:util";
import {existsSync,mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync,appendFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {encode,restore,submit,trySubmit,perspective} from "../engine/index.ts";
import {checkContest} from "../engine/contest/check.ts";
import {resolveContest} from "../engine/contest/verdict.ts";
import {resultVoices} from "../engine/voice-origin.ts";
import {pilotSpeech} from "../ui/hero-voice.ts";
import {rankedEntries,rankedPairs} from "../standard/ranked.ts";
import {rankedTerminal,rankedBranch} from "./verify-ranked.mjs";
import {branchRuns} from "./ranked-branches.mjs";
import {negativeReplays} from "./negative-replays.mjs";

const cohort=[ // page, revision, original seed, opposite outcome seed
  [4743,35663,1,9],[4367,33910,5,130],[13237,38562,5,135],[3670,38095,5,9],
  [3807,41430,17,2],[12409,35968,4,0],[17464,40681,4,8],[3833,41427,5,9],
  [3998,31044,0,5],[2973,27963,5,1],[3525,38004,5,9],[3521,38176,5,51],
];
const root=fileURLToPath(new URL("../",import.meta.url));
const runner=resolve(root,"formal/.lake/build/bin",process.platform==="win32"?"rules.exe":"rules");
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();

function step(previous,m,action){
  const g=m.state;
  for(const {seat} of g.players){
    const v=perspective(g,seat);
    assert.equal(v.seed,undefined);
    assert.equal(v.drawPile,undefined);
    if(!g.draft || seat!==g.prompt.actor)assert.deepEqual(v.candidates,[]);
    for(const p of v.players){
      assert.equal(p.hand,undefined);
      assert.equal(p.storage,undefined);
      if(p.seat!==seat && p.general?.versionKey==="msgs-3998-classic")assert.equal(p.fields,undefined);
    }
  }
  // An action can resolve several effects. Check each public death, not
  // merely the number of deaths between two accepted commands.
  const live=new Map(previous.state.players.filter(p=>p.life!=="dead").map(p=>[p.seat,p.team]));
  let decisive;
  for(const e of g.events.filter(e=>e.seq>previous.state.sequence && e.type==="death")){
    assert.equal(new Set(live.values()).size,2);
    assert.ok(live.delete(e.actor));
    if(new Set(live.values()).size===1)decisive=e.seq;
  }
  assert.deepEqual([...live.keys()],g.players.filter(p=>p.life!=="dead").map(p=>p.seat));
  assert.equal(decisive===undefined,g.result===null);
  if(g.result===null)return;
  const scenario=g.scenario;
  const resumed=submit(restore(scenario,encode(previous)),action);
  assert.deepEqual(resumed.state,g);
  const saved=encode(m);
  const retry=trySubmit(m,{...action,at:g.revision});
  assert.equal(retry.accepted,false);
  assert.equal(retry.match,m);
  assert.deepEqual(encode(m),saved);
  const teams=new Set(g.players.filter(p=>p.life!=="dead").map(p=>p.team));
  assert.deepEqual([...teams],[g.result]);
  assert.deepEqual(g.winners,g.players.filter(p=>p.team===g.result).map(p=>p.seat));
  assert.equal(g.winners.length,2);
  const results=g.events.filter(e=>e.type==="result");
  assert.equal(results.length,1);
  const [e]=results;
  assert.equal(e.winner,g.result);
  assert.ok(e.seq>decisive);
  const owner=g.players.find(p=>p.general.versionKey===scenario.ranked.versionKey);
  const kind=owner.team===g.result?"win":"loss";
  const address={versionKey:owner.general.versionKey,kind,sourceId:"hero",branchId:"base"};
  assert.deepEqual(e.voiceOrigins,[{actor:owner.seat,...address}]);
  for(const {seat} of g.players){
    const view=perspective(g,seat);
    const speech=pilotSpeech();
    const observe=event=>speech.observe({...view,events:[event]},0);
    for(const wrong of ["draw",kind==="win"?"loss":"win"]){
      speech.reset(scenario.id,previous.state.sequence);
      assert.deepEqual(observe({...e,voiceOrigins:[{actor:owner.seat,...address,kind:wrong}]}),[]);
    }
    speech.reset(scenario.id,previous.state.sequence);
    assert.deepEqual(observe(e),seat===owner.seat?[{seq:e.seq,address,available:false}]:[]);
    assert.deepEqual(observe(e),[]);
    assert.equal(speech.take(),undefined);
    speech.reset(scenario.id,g.sequence);
    assert.deepEqual(speech.observe(perspective(resumed.state,seat),0),[]);
    assert.equal(speech.take(),undefined);
  }
  // Negative snapshots only. Never feed synthetic results into positive evidence.
  const draw={...g,result:"draw",winners:[]};
  assert.throws(()=>checkContest(draw),/ranked draw/);
  const empty={...draw,players:g.players.map(p=>({...p,life:"dead",hp:0,hand:[],delays:[],
    storage:[],equipment:{},linked:false,faceDown:false,shield:0}))};
  assert.throws(()=>checkContest(empty),/ranked draw/);
  assert.deepEqual(resultVoices(empty,"draw",[]),[]);
  assert.throws(()=>resolveContest({...empty,result:null}),/cannot lose both teams/);
}

function line(d,address){
  const rows=d.voice.lines.filter(l=>isDeepStrictEqual(l.address,address));
  assert.equal(rows.length,1,JSON.stringify(address));
  const [l]=rows;
  assert.ok(l.subtitle.trim());
  assert.equal(l.approved,false);
  if(l.audio!==null)assert.equal(existsSync(resolve(root,l.audio)),false,l.audio);
  return l.subtitle;
}

function audit(dir){
  const bad=negativeReplays(runner,"ranked");
  const rows=[];
  let count=0;
  for(const [page,revision,primary,other] of cohort){
    const versionKey="msgs-"+page+"-classic";
    const d=JSON.parse(readFileSync(resolve(root,"docs/tasks/hero-bundles/ranked",versionKey+".json")));
    assert.equal(d.versionKey,versionKey);
    assert.equal(d.revision,revision);
    assert.deepEqual(rankedEntries.find(r=>r.versionKey===versionKey),{versionKey,revision});
    const hero=rankedPairs(versionKey).ranked;
    assert.equal(d.name,hero.name);
    assert.equal(d.faction,hero.faction);
    assert.equal(d.run.seed,primary);
    const draw=line(d,{versionKey,kind:"draw",sourceId:"hero",branchId:"base"});
    const runs=[],prefixes=[];
    function verify({record,run},expected,prefix=false){
      if(expected)for(const field of ["seed","seat","moves","events",...(prefix?[]:["winner"])])
        assert.deepEqual(run[field],expected[field],versionKey+" "+field);
      for(const e of run.events)line(d,{kind:"skill",...e.origin});
      for(const e of run.lifecycle){
        assert.notEqual(e.address.kind,"draw");
        line(d,e.address);
      }
      appendFileSync(resolve(dir,prefix?"ranked-prefix":"ranked"),JSON.stringify(record)+"\n",{mode:0o600});
      (prefix?prefixes:runs).push(run);
      if(prefix)return;
      count++;
      record.game.steps.at(-1).next.result=1;
      record.game.steps.at(-1).next.winners=[];
      record.moves.at(-1).next.result=1;
      bad.add(versionKey+" illegal draw "+run.seed,record);
      for(const p of record.game.steps.at(-1).next.seats){p.life=2;p.hp=0}
      bad.add(versionKey+" no team remaining "+run.seed,record);
    }
    verify(rankedTerminal(versionKey,primary,step),d.run);
    for(const extra of d.run.additional??[])verify(rankedTerminal(versionKey,extra.seed,step),extra);
    verify(rankedTerminal(versionKey,other,step));
    const scenario=rankedPairs(versionKey),branches=branchRuns(scenario);
    assert.equal(branches.length,d.run.prefixes.length);
    branches.forEach((b,i)=>verify(rankedBranch(scenario,b),d.run.prefixes[i],true));
    assert.deepEqual(new Set(runs.map(r=>r.lifecycle.at(-1).address.kind)),new Set(["win","loss"]));
    rows.push({versionKey,revision,draw:{subtitle:draw,status:"unreachable"},runs,prefixes});
  }
  assert.equal(count,25);
  for(const kind of ["ranked","ranked-prefix"])
    execFileSync(runner,[kind,resolve(dir,kind)],{stdio:"inherit"});
  const rejectedDraws=bad.finish();
  assert.equal(rejectedDraws,count*2);
  const head=git("rev-parse","HEAD"),tree=git("rev-parse","HEAD^{tree}");
  const dirty=!!git("status","--porcelain");
  const out=resolve(root,".nsh/ci/reports");
  mkdirSync(out,{recursive:true});
  writeFileSync(resolve(out,"ranked-results.json"),JSON.stringify({head,tree,dirty,
    rejectedDraws,playback:"pending",rows},null,2)+"\n");
  console.log({head,tree,dirty,rejectedDraws});
}
const dir=mkdtempSync(resolve(tmpdir(),"ranked-results-"));
try{audit(dir)}finally{rmSync(dir,{recursive:true,force:true})}
