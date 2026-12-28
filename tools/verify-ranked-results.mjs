// Historical local pairs audit. Keep private replay data out of the report.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {isDeepStrictEqual} from "node:util";
import {existsSync,mkdtempSync,mkdirSync,readFileSync,rmSync,writeFileSync,appendFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {newMatch,encode,restore,submit,trySubmit,perspective} from "../engine/index.ts";
import {checkContest} from "../engine/contest/check.ts";
import {resolveContest} from "../engine/contest/verdict.ts";
import {resultVoices} from "../engine/voice-origin.ts";
import {pilotSpeech} from "../ui/hero-voice.ts";
import {rankedEntries,rankedPairs} from "../standard/ranked.ts";
import {rankedTerminal,rankedBranch,rankedPlan} from "./verify-ranked.mjs";
import {rankedSource} from "./ranked-evidence.mjs";
import {reference} from "./ranked-result-reference.mjs";
import {negativeReplays} from "./negative-replays.mjs";

const original=[ // #39 page, revision, original seed, opposite outcome seed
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
    assert.deepEqual(observe({...e,winner:1-g.result}),[]);
    speech.reset(scenario.id,previous.state.sequence);
    assert.deepEqual(observe({...e,voiceOrigins:[...e.voiceOrigins,...e.voiceOrigins]}),[]);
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

// Feed the same accepted inputs to a second fresh match. No state is copied
// across games. Check every committed event and the entire final state.
function replay(scenario,seed){
  let other=newMatch(scenario,seed);
  return (previous,m,action)=>{
    other=submit(other,action);
    assert.equal(other.state.revision,m.state.revision);
    assert.deepEqual(other.state.events,m.state.events);
    if(m.state.result!==null){
      assert.deepEqual(other.state,m.state);
      assert.equal(encode(other),encode(m));
    }
    step(previous,m,action);
  };
}

function audit(dir){
  const bad=negativeReplays(runner,"ranked");
  const rows=[];
  let count=0;
  const frozen=JSON.parse(readFileSync(new URL("./ranked-result-reference.json",import.meta.url)));
  assert.equal(frozen.baseline,"32d615d7bb82d817c2f31730aa21e373a5e1cbb7");
  assert.equal(frozen.rows.length,28);
  // Keep all 28 reference rows immutable. This new row was captured from
  // separate real games in the SP Sun branch, never from the #147 baseline.
  const sun=JSON.parse(readFileSync(new URL("./ranked-sp-sun-reference.json",import.meta.url)));
  assert.deepEqual([sun.versionKey,sun.revision],["msgs-3004-classic",41422]);
  const ren=JSON.parse(readFileSync(new URL("./ranked-ren-reference.json",import.meta.url)));
  assert.deepEqual([ren.versionKey,ren.revision],["msgs-1990-classic",34822]);
  const targets=[...frozen.rows,sun,ren];
  assert.deepEqual(targets.map(({versionKey,revision})=>({versionKey,revision})),rankedEntries);
  for(const expected of targets){
    const {versionKey,revision}=expected;
    const scenario=rankedPairs(versionKey),hero=scenario.ranked;
    const {seed:primary,extraSeeds,branches}=rankedPlan(scenario);
    const old=original.find(([page])=>versionKey==="msgs-"+page+"-classic");
    const path=resolve(root,"docs/tasks/hero-bundles/ranked",versionKey+".json");
    const d=rankedSource(hero);
    assert.equal(d.revision,revision);
    const receipt=existsSync(path)?JSON.parse(readFileSync(path)):null;
    if(old || ["msgs-1990-classic","msgs-3004-classic","msgs-2048-classic","msgs-1065-classic","msgs-2153-classic"].includes(versionKey))
      assert.ok(receipt,versionKey+" missing stable receipt");
    if(old){
      assert.deepEqual(old.slice(1,3),[revision,primary]);
    }
    if(receipt){
      assert.equal(receipt.versionKey,versionKey);
      assert.equal(receipt.revision,revision);
      assert.equal(receipt.name,hero.name);
      assert.equal(receipt.faction,hero.faction);
      assert.equal(receipt.run.seed,primary);
      assert.deepEqual(receipt.run.additional?.map(r=>r.seed)??[],extraSeeds);
      assert.equal(branches.length,receipt.run.prefixes.length);
      assert.deepEqual(receipt.voice.lines.map(({triggers,...l})=>l),
        d.voice.lines.map(({triggers,...l})=>l));
    }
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
      const final=record.game.steps.at(-1).next;
      final.result=record.moves.at(-1).next.result=2+(1-run.winner);
      final.winners=final.seats.flatMap((p,i)=>p.team===1-run.winner?[i]:[]);
      bad.add(versionKey+" wrong winning team "+run.seed,record);
      final.result=1;
      final.winners=[];
      record.moves.at(-1).next.result=1;
      bad.add(versionKey+" illegal draw "+run.seed,record);
      for(const p of final.seats){p.life=2;p.hp=0}
      bad.add(versionKey+" no team remaining "+run.seed,record);
    }
    const seeds=[primary,...extraSeeds,...(old?[old[3]]:[])];
    assert.equal(new Set(seeds).size,seeds.length);
    for(const [i,seed] of seeds.entries()){
      verify(rankedTerminal(versionKey,seed,replay(scenario,seed)),
        i===0?receipt?.run:receipt?.run.additional?.[i-1]);
    }
    branches.forEach((b,i)=>verify(rankedBranch(scenario,b),receipt?.run.prefixes[i],true));
    assert.deepEqual(reference(versionKey,revision,runs,prefixes),expected,versionKey+" baseline drift");
    assert.deepEqual(new Set(runs.map(r=>r.lifecycle.at(-1).address.kind)),new Set(["win","loss"]));
    assert.ok(runs.some(r=>r.lifecycle.some(e=>e.address.kind==="death")));
    const all=[...runs,...prefixes];
    const lines=d.voice.lines.map(({address,subtitle,file})=>{
      const triggers=all.reduce((sum,r)=>sum+(address.kind==="skill"?
        r.events.filter(e=>isDeepStrictEqual(address,{kind:"skill",...e.origin})):
        r.lifecycle.filter(e=>isDeepStrictEqual(address,e.address))).length,0);
      const silent=versionKey==="msgs-3521-classic" && address.skillId==="sk-3522";
      if(silent || address.kind==="draw")assert.equal(triggers,0);
      else assert.ok(triggers>0,JSON.stringify(address));
      return {address,subtitle,file,triggers,approved:false};
    });
    rows.push({versionKey,revision,lines,name:hero.name,faction:hero.faction,eligibility:d.eligibility,
      publicSha256:expected.publicSha256,draw:{subtitle:draw,status:"unreachable"},runs,prefixes});
  }
  const legacy=rows.slice(0,28);
  assert.equal(legacy.flatMap(r=>r.runs).length,65);
  assert.equal(legacy.flatMap(r=>r.prefixes).length,48);
  assert.equal(rows.slice(0,29).flatMap(r=>r.runs).length,68);
  assert.equal(count,70);
  assert.equal(rows.slice(0,29).flatMap(r=>r.prefixes).length,51);
  assert.equal(rows.flatMap(r=>r.prefixes).length,52);
  for(const kind of ["ranked","ranked-prefix"])
    execFileSync(runner,[kind,resolve(dir,kind)],{stdio:"inherit"});
  assert.equal(bad.finish(),count*3);
  const rejectedDraws=count*2,rejectedWrongTeam=count;
  const head=git("rev-parse","HEAD"),tree=git("rev-parse","HEAD^{tree}");
  const dirty=!!git("status","--porcelain");
  const out=resolve(root,".nsh/ci/reports");
  const folder=resolve(out,"ranked-results");
  mkdirSync(folder,{recursive:true});
  for(const row of rows){
    const summary={head,tree,dirty,...row,mode:"historical-local-pairs",
      replay:{sameInputs:true,eventsIdentical:true,saveIdentical:true,restoreSilent:true},
      lean:{complete:row.runs.length,prefixes:row.prefixes.length,
        rejectedDraws:2*row.runs.length,rejectedWrongTeam:row.runs.length},
      playback:"pending",independentReview:"pending",accepted:false};
    writeFileSync(resolve(folder,row.versionKey+".json"),JSON.stringify(summary,null,2)+"\n");
  }
  writeFileSync(resolve(out,"ranked-results.json"),JSON.stringify({head,tree,dirty,
    rejectedDraws,rejectedWrongTeam,playback:"pending",rows},null,2)+"\n");
  console.log({head,tree,dirty,rejectedDraws,rejectedWrongTeam});
}
const dir=mkdtempSync(resolve(tmpdir(),"ranked-results-"));
try{audit(dir)}finally{rmSync(dir,{recursive:true,force:true})}
