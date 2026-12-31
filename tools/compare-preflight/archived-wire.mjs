// Independent provenance audit for the four pinned producers in I52-Guan.md.
// With the original commits present: node tools/compare-preflight/archived-wire.mjs --export
// Or supply their unmodified output directories: .../archived-wire.mjs --root DIR
// This conversion is deliberately not a fallback of the production reader.
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {execFileSync,spawnSync} from "node:child_process";
import {existsSync,mkdirSync,readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {isDeepStrictEqual} from "node:util";
import {newMatch,legalActions,submit} from "../../engine/index.ts";
import {project,command,authorize,certify,checkFrame} from "../../engine/kernel.ts";
import {answerMatches} from "../../engine/ruleset/answers.ts";
import {catalog} from "../../engine/generated.ts";
import {pilotIdentity} from "../../standard/hero-pilot.ts";
import {legacyStockMigration} from "../../content/legacy-stock-pack.ts";
import {archivedFields,archivedPrompts,archivedPayments,archivedPhase} from "../../content/legacy-evidence.ts";
import {legacyFrame,originalStock} from "../legacy-replay.mjs";

const fixtures=[
  [49,"a566da41e10ad60bc79214d95f7bac5d953d363f",3338,1,"chen-experiment/seed1",
    "3f46e30e2d0dab5d7e08d71c278f768eedd7a6eecddabfb268de32d594d9ceee",["tools/verify-h4b-chen.mjs"]],
  [50,"39ff1cff2ecb3cb184932a857896755369216a5d",3664,1,"yang-borrow/hand",
    "bd4846528e6046bf1f941f34591421d814c83a07393ffc8b0070439b571172c0",["tools/compare-preflight/real-borrow.mjs"]],
  [51,"c35283f9af954ee51771c16d2d020adb45e77ba1",12848,100,"qian-shixia/shield-take-loss",
    "6de4cc51095e82f25e673cfbc1335b024ad6144b9b6ce4d3a2372e9f1cea308a",["tools/compare-preflight/real-qian.mjs","--take-fixed"]],
  [52,"9e128dde8909271dd65cae3763f6bec0de022b0d",1556,32,"jie-dai/mount-32",
    "3f30419256e9294a1d014e75ce0064760e2d338ff722cff64574aacfc1f82320",["tools/compare-preflight/real-jie-dai.mjs","32","mount"]],
];
const runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
const out=".nsh/verify/archive";
mkdirSync(out,{recursive:true});
const arg=process.argv.indexOf("--root");
const folder=resolve(arg===-1?".nsh":process.argv[arg+1]);

function load([release,commit,,,path,sha,driver]){
  const dir=resolve(folder,"base"+release),file=resolve(dir,".nsh/verify",path+".ndjson");
  if(process.argv.includes("--export")&&!existsSync(file)){
    assert(!existsSync(dir),"refusing to overwrite "+dir);
    mkdirSync(dir,{recursive:true});
    const input=execFileSync("git",["archive",commit,"engine","standard","content","tools","tests",
      "docs/tasks/hero-bundles/integration"],{maxBuffer:64*1024*1024});
    execFileSync("tar",["-xf","-","-C",dir],{input});
    execFileSync(process.execPath,[...driver,"--host-only"],{cwd:dir});
  }
  const data=readFileSync(file);
  assert.equal(createHash("sha256").update(data).digest("hex"),sha,"wrong historical producer: "+path);
  return JSON.parse(data);
}
function verify(label,trace,revision){
  const path=resolve(out,label+".ndjson");
  writeFileSync(path,JSON.stringify(trace)+"\n");
  const r=spawnSync(runner,["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  if(revision===undefined){
    assert.equal(r.status,0,r.stderr);
    assert.match(r.stdout,new RegExp("Lean accepted 1 complete match, "+trace.moves.length+" submitted moves"));
  }else{
    assert.equal(r.status,1,r.stdout);
    assert(r.stderr.includes("rejected after revision "+revision+","),r.stderr);
  }
}

// No other qualified character was a draft candidate in these fixtures.
// Require all retired channels to be present and exactly inactive.
const retired={
  mouReady:false,mouMarks:0,mouGuardRound:0,mouTickets:[],mouCreated:[],mouConsumed:[],mouDamage:[],
  mouCards:[],mouTicket:0,mouPaid:[],mouTarget:0,mouHit:null,mouMenus:[],
  zhenExempt:[],zhenRemaining:[],chunLost:0,chunCost:0,chunPicked:[],chunTargets:[],
  louSpent:false,louPending:[],louMenu:[],louResponse:false,
  xiaMask:0,xiaNext:0,xiaPrev:0,xiaHarm:0,xiaHits:[],xiaSkips:[],xiaMenus:[],
  supplyCard:0,supplyTargets:[],hanSupplies:[],sunLiuScraps:[],sunLiuTargets:[],sunLiuCards:[],
};
const reverse=m=>new Map([...m].map(([k,v])=>[v,k]));
const fields=reverse(archivedFields),prompts=reverse(archivedPrompts);
const stock=legacyStockMigration.source.rules;
const oldJudgment=j=>({
  chenCards:j.cards,chenTargets:j.targets,chenPaid:j.paid,chenRetrials:j.retrials,
  chenPending:j.pending.map(({program,...entry})=>entry),chenRewards:j.rewards.map(({program,...entry})=>entry),
  chenJournal:j.journal.map(({program,...entry})=>entry),
});

function migrate(raw,initial,live,following){
  const {pilot:previous,rongBranch,rongTarget,qing,[archivedPhase]:wasAsking,...rest}=raw;
  assert.equal(wasAsking,false);
  assert.deepEqual(initial.phaseWindow,{request:[],answer:[]});
  assert.deepEqual(rest.book,stock);
  assert.deepEqual(qing,{used:[],initial:0,card:0,eligible:false});
  assert.equal(rongBranch,"");assert.equal(rongTarget,0);
  // Status tickets were not present on this wire. Obtain them from an
  // exact command replay, including grants whose flags expired on turn end.
  const judgment=(live??initial).pilot.judgment;
  const unchanged={...retired,...oldJudgment(judgment)};
  for(const [k,v] of Object.entries(unchanged))assert.deepEqual(previous[k],v,k);
  const pilot={...initial.pilot,judgment};
  // None of these pinned drafts includes a conversion owner. The round
  // trip below must reproduce both historical scalars on every frame.
  assert.deepEqual(archivedPayments.map(key=>previous[key]),[0,false]);
  assert.deepEqual(pilot.paymentTracks,[]);
  if(live?.pilot.interruptions){
    for(const r of live.pilot.interruptions){
      assert.equal(r.route,"shield");
      assert.deepEqual(raw.people[r.target].edits[r.index],{kind:3,value:r.amount});
    }
    pilot.interruptions=live.pilot.interruptions;
  }
  for(const [k,v] of Object.entries(previous)){
    if(Object.hasOwn(unchanged,k)||archivedPayments.includes(k))continue;
    const key=fields.get(k)??k;
    assert(Object.hasOwn(pilot,key),"unknown historical field "+k);
    if(k==="tag"){
      const tag=live?.pilot.tag;
      const oldTag={judgmentPay:"chenPay",judgmentTarget:"chenTarget",judgmentRetrial:"chenRetrial",judgmentStatus:""};
      if(Object.hasOwn(oldTag,tag)){assert.equal(v,oldTag[tag]);pilot.tag=tag;}
      else pilot.tag=prompts.get(v)??v;
    }else if(k==="daiPaid"){
      pilot.gatePaid=v?[v-1,catalog[v-1][2]%2]:[];
    }else pilot[key]=v;
  }
  const frame={...rest,pilot,phaseWindow:initial.phaseWindow,evidenceVersion:initial.evidenceVersion,refund:initial.refund,
    counterWindow:initial.counterWindow,decisionBranch:rongBranch,decisionTarget:rongTarget};
  // These four producers recorded the response only in the next journal.
  // Recover its exact key from the archived command and observation. Only
  // compare with a current prompt after authenticating the old wire itself.
  assert(!Object.hasOwn(raw,"ruleAnswer"));
  assert.equal(!!following,raw.result===0);
  if(following){
    assert.equal(following.next.revision,raw.revision+1);
    assert(answerMatches(raw,following.next,following.action),"unbound historical reply");
    const answer=following.next.journal[0]?.step?.label?.answer;
    if(answer){
      assert.deepEqual(following.action,command({type:"choose",at:raw.revision,actor:raw.actor,index:answer.yes?0:1}));
      frame.ruleAnswer=answer.key;
    }
  }
  assert.deepEqual(frame.ruleAnswer,live?.ruleAnswer,"historical answer prompt");
  // A round trip must preserve the archived flat payment and all shared ledgers.
  const old=legacyFrame(frame);
  assert(!Object.hasOwn(old,"ruleAnswer"));
  assert.equal(old[archivedPhase],wasAsking);
  for(const [k,v] of Object.entries(previous))if(k!=="tag"&&!Object.hasOwn(unchanged,k))
    assert.deepEqual(old.pilot[k],v,k);
  return frame;
}

const audits=[];
for(const fixture of fixtures){
  const [release,,id,seed]=fixture,archive=load(fixture),version="msgs-"+id+"-classic";
  let m=newMatch(pilotIdentity(5,version),seed);
  const fresh=project(m.state);
  assert.deepEqual(originalStock(fresh.book),stock);
  assert.deepEqual(fresh.pool.flat().filter(v=>v.startsWith("msgs-")),[version]);
  const initial=migrate(archive.initial,fresh,fresh,archive.moves[0]);
  assert.deepEqual(initial,{...fresh,book:stock});
  checkFrame(initial);
  const trace={initial,moves:[]};
  const oldPasses=[];
  let s=initial,hooks=0;
  for(const [i,row] of archive.moves.entries()){
    const {action}=row;
    assert.deepEqual(Object.keys(row.next).sort(),Object.keys(archive.initial).sort());
    assert.deepEqual(Object.keys(row.next.pilot).sort(),Object.keys(archive.initial.pilot).sort());
    let live;
    if(release!==52){
      const choices=legalActions(m.state).filter(a=>isDeepStrictEqual(command(a),action));
      assert.equal(choices.length,1);
      m=submit(m,choices[0]);
      live=project(m.state);
    }
    const t=migrate(row.next,fresh,live,archive.moves[i+1]);
    if(live){
      const expected={...live,book:stock};
      if(release===51&&live.pilot.tag==="recordLoss"){
        assert.deepEqual(m.state.stack.map(e=>e.kind),["next","phaseHooks"]);
        expected.depth--;hooks++;
      }
      assert.deepEqual(t,expected);
    }
    authorize(s,action);certify(s,t,action);
    trace.moves.push({action,next:t});
    // In this release the response filter ran after the window opened.
    // Keep both pass-only prompts and prove that using the banned card fails.
    if(release===52&&[110,165].includes(s.revision)){
      const [target,colour]=s.pilot.materialBan;
      assert.equal(target,s.actor);assert.equal(s.demand,1);assert.equal(action.kind,7);
      const card=s.people[target].hand.find(i=>catalog[i][0]==="闪"&&catalog[i][2]%2===colour);
      assert.notEqual(card,undefined);
      const bad={...action,kind:6,costs:[card]};
      assert.throws(()=>authorize(s,bad),/Identity kernel rejected/);
      oldPasses.push([s.revision,bad]);
    }
    s=t;
  }
  assert.equal(hooks,release===51?3:0);
  assert.equal(oldPasses.length,release===52?2:0);
  assert.deepEqual(trace.moves.map(e=>e.action),archive.moves.map(e=>e.action));
  audits.push({fixture,hooks,trace,oldPasses});
}
for(const {fixture,hooks,trace,oldPasses} of audits){
  const [release]=fixture;
  verify("base"+release,trace);
  for(const [revision,bad] of oldPasses){
    const attack=structuredClone(trace);attack.moves[revision].action=bad;
    verify("base"+release+"-rejected-"+revision,attack,revision);
  }
  console.log("ARCHIVE_WIRE",JSON.stringify({release,moves:trace.moves.length,hooks,
    historicalPasses:oldPasses.map(([i])=>i),sha256:fixture[5]}));
}
