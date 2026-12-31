import {legacyTranscript,namedSave,originalStock} from "./legacy-replay.mjs";
import {checkFieldChoices} from "./choice-controls.mjs";
import {trackPilot,reportPilot} from "./hero-evidence.mjs";
import {spawnSync} from "node:child_process";
import {mkdirSync,readFileSync,writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {newMatch,encode,submit,trySubmit,restore,restoreAsync,checkState,perspective} from "../engine/index.ts";
import {command,project} from "../engine/kernel.ts";
import {pilotIdentity} from "../standard/hero-pilot.ts";
import {legacyStockMigration} from "../content/legacy-stock-pack.ts";

mkdirSync(".nsh/verify",{recursive:true});
function verify(key,traces,negative=null){
  const path=".nsh/verify/"+key+(negative?".negative":"")+".ndjson";
  writeFileSync(path,traces.map(t=>JSON.stringify(t)+"\n").join(""));
  const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["verify",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,negative?1:0,r.stderr);
  if(negative!==null)assert.ok(r.stderr.includes("rejected after revision "+negative+","),r.stderr);
  console.log(negative?r.stderr.trim():r.stdout.trim());
}
import {legalActions} from "../engine/index.ts";
import {guanDecision} from "../tests/guan.ts";
import {guan,hongju,qingce,zhengrong} from "../tests/guan-reference.ts";
import {pilotSpeech} from "../ui/hero-voice.ts";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";

const mode=pilotIdentity(5,guan),seat=4,seed=0;
const digest=s=>createHash("sha256").update(s).digest("hex");
const report={versionKey:guan,revision:26745,mode:mode.id,seed,seat,
  commit:execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim(),
  events:[],restored:[],refusals:[],accepted:false,playback:"pending"};
const speech=pilotSpeech();
speech.reset(mode.id,0);
let m=newMatch(mode,seed);
const trace={initial:project(m.state),moves:[]};
const record=trackPilot(trace,mode,seed);
const resume=x=>{
  const saved=encode(x),loaded=restore(mode,saved);
  assert.deepEqual(loaded.state,x.state);
  assert.equal(encode(loaded),saved);
  return loaded;
};
function alternatives(start){
  const p=start.state.players[seat],skip=submit(start,legalActions(start.state).at(-1));
  assert.deepEqual(skip.state.players[seat].fields,p.fields);
  assert.equal(skip.state.players[seat].maxHp,3);
  let pair=start;
  for(let i=0;i<4;i++){
    pair=resume(submit(pair,legalActions(pair.state)[0]));
    assert.deepEqual(perspective(pair.state,0).actions,[]);
  }
  pair=submit(pair,legalActions(pair.state).at(-1));
  const next=pair.state.players[seat];
  assert.ok(next.hand.includes(p.fields[0])&&next.hand.includes(p.fields[1]));
  assert.deepEqual(next.fields,[p.fields[2],p.hand[0],p.hand[1]]);
  assert.equal(next.maxHp,3);
}
while(m.state.prompt && m.state.revision<500){
  const g=m.state,q=g.prompt,p=g.players[seat],a=guanDecision(g);
  if(!g.draft){
    assert.equal(p.general.versionKey,guan);
    assert.equal(p.general.name,"毌丘俭");
    assert.equal(p.general.faction,"魏");
    report.draftedAt??=g.revision;
  }
  const ballot=q.kind==="pick" && /^(征荣|鸿举|清侧)/.test(q.title);
  const refuse=(x,action)=>{
    const before=encode(x),bad=trySubmit(x,action);
    assert.ok(!bad.accepted && bad.match===x && encode(x)===before);
  };
  if(ballot){
    assert.equal(q.actor,seat);
    for(let i=0;i<seat;i++){
      const view=perspective(g,i);
      assert.equal(view.prompt.title,"选择中");
      assert.deepEqual(view.prompt.options,[]);
      assert.deepEqual(view.actions,[]);
      assert.ok(!("hand" in view.players[seat]));
    }
    refuse(m,{...a,actor:0});refuse(m,{...a,index:q.options.length});
    m=resume(m);report.restored.push(g.revision);
    if(q.title==="征荣"){
      assert.ok(q.options.every(o=>o.target!==undefined&&o.target!==seat&&o.card===undefined));
      assert.equal(p.h4honor%2,0);
    }
    if(g.revision===254)alternatives(m);
    if(q.title==="清侧"){
      const cancel=submit(m,legalActions(g).at(-1));
      assert.deepEqual(cancel.state.players[seat].fields,p.fields);
      assert.deepEqual(cancel.state.discardPile,g.discardPile);
      assert.ok(!cancel.state.events.some(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin));
    }
  }
  m=submit(m,a);
  const t=m.state,r=t.players[seat];
  checkState(t);
  record(m,g.sequence);
  if(ballot){refuse(m,a);report.refusals.push(g.revision);}
  trace.moves.push({action:command(a),next:project(t)});
  const view=perspective(t,0),delta=t.events.filter(e=>e.seq>g.sequence&&e.type==="skill"&&e.origin);
  const observed=speech.observe(view,g.sequence).filter(e=>e.address.kind==="skill");
  assert.deepEqual(speech.observe(view,g.sequence),[]);
  assert.equal(speech.take(),undefined);
  assert.equal(observed.length,delta.length);
  for(const e of delta){
    const id=e.origin.skillId,derived=id===qingce.id;
    assert.equal(e.actor,seat);
    assert.deepEqual(e.origin,{versionKey:guan,skillId:id,sourceId:derived?hongju.id:"printed",branchId:"base"});
    const ticket=observed.find(x=>x.seq===e.seq);
    assert.deepEqual(ticket.address,{kind:"skill",...e.origin});
    assert.equal(ticket.available,false);
    if(derived){
      // Use the real public event and its restored public speaker. No clip or test audio.
      const reject=(event=e,player={},prompt=view.prompt)=>{
        const guard=pilotSpeech();guard.reset(mode.id,g.sequence);
        const players=view.players.map(x=>x.seat===seat?{...x,...player}:x);
        assert.deepEqual(guard.observe({...view,players,events:[event],prompt},g.sequence),[]);
        assert.equal(guard.take(),undefined);
      };
      for(const patch of [{sourceId:"printed"},{sourceId:"derived"},{sourceId:"sk-265"},
        {branchId:"unknown"},{kind:"death"}])reject({...e,origin:{...e.origin,...patch}});
      reject(e,{spent:[]});
      reject(e,{spent:["msgs-263-classic/sk-265"]});
      reject(e,{general:{...view.players[seat].general,skills:[]}});
      reject(e,{partner:view.players[seat].general});
      reject(e,{seat:0});
      reject(e,{}, {kind:"draft",actor:seat});
      reject({...e,actor:0});
      const step=q.options[a.index].steps[0];
      assert.equal(step.kind,"field");
      assert.equal(step.id,1000006);
      assert.equal(step.stage,"grant");
      assert.ok(p.fields.includes(step.card)&&!r.fields.includes(step.card));
      assert.ok(t.discardPile.includes(step.card)&&t.discardPile.includes(step.discard));
      assert.ok(r.spent.includes(hongju.key));
    }else{
      if(id===zhengrong.id){
        const target=g.players[q.options[a.index].target],card=r.fields.at(-1);
        assert.ok([...target.hand,...Object.values(target.equipment)].includes(card));
        assert.equal(r.fields.length,(p.fields?.length??0)+1);
      }else{
        assert.equal(id,hongju.id);
        assert.equal(t.turn.phase,"prepare");
        assert.ok(t.players.some(x=>x.life==="dead")&&r.fields.length>=3);
        assert.equal(r.hand.length,p.hand.length+r.fields.length);
      }
    }
    for(const patch of [{skillId:"sk-0"},{versionKey:guan+"-alt"},{sourceId:"acquired"}]){
      const guard=pilotSpeech();guard.reset(mode.id,g.sequence);
      assert.deepEqual(guard.observe({...view,events:[{...e,origin:{...e.origin,...patch}}]},g.sequence),[]);
    }
    const guard=pilotSpeech();guard.reset(mode.id,g.sequence);
    assert.deepEqual(guard.observe({...view,events:[e],players:view.players.map(x=>x.seat===seat?{...x,concealed:true}:x)},g.sequence),[]);
    guard.reset(mode.id,t.sequence);
    assert.deepEqual(guard.observe(perspective(resume(m).state,0),0),[]);
    assert.equal(guard.take(),undefined);
    report.events.push({at:t.revision,seq:e.seq,...e.origin,route:"missing"});
  }
}
assert.equal(m.state.result,"主忠");
assert.equal(m.state.revision,283);
assert.deepEqual(report.events.map(e=>e.at),[44,177,244,254,259,261,263,271,273]);
assert.deepEqual([zhengrong,hongju,qingce].map(s=>report.events.filter(e=>e.skillId===s.id).length),[4,1,4]);
assert.equal(report.restored.length,11);
assert.equal(report.refusals.length,11);
resume(m);
verify(guan,[trace]);
checkFieldChoices(trace,guan,[[43,"sample"],[254,"exchange"],[255,"exchange"],[256,"exchange"],
  [258,"grant"],[260,"grant"],[262,"grant"],[272,"grant"]]);
const counterexamples=[
  [43,"wrong-seat",x=>x.action.actor=0],
  [43,"bad-deposit",x=>x.next.transfers.find(m=>m.dst===47).src=1],
  [256,"no-awakening",x=>x.next.people[seat].awakened=false],
  [256,"wrong-swap",x=>x.next.transfers.find(m=>m.src===47).dst=1],
  [257,"wrong-source",x=>x.action.name="msgs-263-classic/sk-273"],
  [258,"unpaid",x=>x.next.transfers.shift()]
];
for(const [index,name,corrupt] of counterexamples){
  const bad=structuredClone(trace);corrupt(bad.moves[index]);
  verify(guan+"-"+name,[bad],index);
}
Object.assign(report,{moves:m.state.revision,result:m.state.result,lean:"accepted",leanRejected:counterexamples.map(a=>a[1]),
  saveSha256:digest(encode(m)),traceSha256:digest(JSON.stringify(trace)+"\n")});
// The original ab1611c engine independently produced this exact 283-command
// fixture. Authenticate it before allowing the reviewed stock-rule upgrade.
const legacySaved=readFileSync(new URL("./fixtures/unified/legacy-stock-guan-save.json",import.meta.url),"utf8");
const legacyExpected=JSON.parse(readFileSync(new URL("./fixtures/unified/legacy-stock-guan-expectation.json",import.meta.url),"utf8"));
assert.equal(legacyExpected.sourceCommit,"ab1611c3ee12f29cc093ddf16306abdce7dc0f68");
assert.equal(legacyExpected.saveSha256,"0d5e2babfba41de1d5194a39c11d7e14fda555a76d4bbc683d7dc8436bb74386");
assert.equal(digest(legacySaved),legacyExpected.saveSha256,"#60 original fixture changed");
const saved=encode(m),{rules:previousRules,...previousBody}=JSON.parse(legacySaved),{rules:nextRules,...nextBody}=JSON.parse(saved);
assert.notEqual(nextRules,previousRules,"#60 expected a stock-rule version change");
assert.deepEqual(nextBody,previousBody,"#60 seed, scenario, or canonical commands changed");
// Object-key order is not game behavior. Preserve array order while comparing
// every original wire frame, the private terminal state, and all public views.
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==="object"?
  Object.fromEntries(Object.entries(v).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,x])=>[k,canonical(x)])):v;
const canonicalDigest=v=>digest(JSON.stringify(canonical(v)));
const previousTrace=legacyTranscript(trace),stock=legacyStockMigration.source;
for(const frame of [previousTrace.initial,...previousTrace.moves.map(x=>x.next)]){
  frame.book=originalStock(frame.book);
  assert(!frame.people.some(p=>p.general==="msgs-13676-classic"));
  assert.deepEqual(frame.counterWindow,{clock:0,rng:0,menu:[],pending:[],steps:[]});
  delete frame.counterWindow;
  assert.deepEqual(frame.refund,{program:0,owner:0,anchor:0,used:[],initial:0,card:0,eligible:false});
  assert(!Object.hasOwn(frame,"qing"));
  frame.qing={used:[],initial:0,card:0,eligible:false};
  delete frame.refund;
  assert(!frame.people.some(p=>p.general==="msgs-14393-classic"));
  assert.deepEqual(frame.pilot.stockWindow,{program:0,menu:[],spent:[],pending:[],response:false,rng:0,clock:0,note:null});
  delete frame.pilot.stockWindow;
  for(const [key,value] of Object.entries({louSpent:false,louPending:[],louMenu:[],louResponse:false})){
    assert(!(key in frame.pilot));
    frame.pilot[key]=value;
  }
  assert(!frame.people.some(p=>p.general==="msgs-2731-classic"));
  assert.deepEqual(frame.pilot.delayWindow,{program:0,card:0,current:0,clock:0,menu:[],issued:[],waiting:[],
    expired:[],aims:[],pending:null,result:null,declared:null,skipped:false});
  delete frame.pilot.delayWindow;
  for(const [key,value] of Object.entries({supplyCard:0,supplyTargets:[],hanSupplies:[]})){
    assert(!(key in frame.pilot));
    frame.pilot[key]=value;
  }
  // The frozen roster has no judgment listener or paid program.
  assert(!frame.people.some(p=>p.general==="msgs-3338-classic"));
  assert.deepEqual(frame.pilot.judgment,{program:0,cards:[],targets:[],paid:0,retrials:[],pending:[],rewards:[],
    journal:[],issued:[],waiting:[],answered:[],current:0,clock:0});
  delete frame.pilot.judgment;
  for(const key of ["chenCards","chenTargets","chenPaid","chenRetrials","chenPending","chenRewards","chenJournal"]){
    assert(!(key in frame.pilot));
    frame.pilot[key]=key==="chenPaid"?0:[];
  }
  // The old lineup cannot install either suit program or have a suit result.
  assert(!frame.people.some(p=>p.general==="msgs-1532-classic"));
  assert.deepEqual(frame.pilot.suitWindow,{program:0,scraps:[],menu:[],note:null});
  delete frame.pilot.suitWindow;
  for(const key of ["sunLiuScraps","sunLiuTargets","sunLiuCards"]){
    assert(!(key in frame.pilot));
    frame.pilot[key]=[];
  }
  // The settlement and ticket ledgers share one list of actual damage.
  assert.equal(frame.pilot.claimLedger,undefined);
  assert.equal(frame.pilot.applied,undefined);
  assert(!frame.people.some(p=>p.general==="msgs-4647-classic"));
  for(const [key,value] of Object.entries({mouReady:false,mouMarks:0,mouGuardRound:0,mouTickets:[],
    mouCreated:[],mouConsumed:[],mouDamage:[],mouCards:[],mouTicket:0,mouPaid:[],mouTarget:0,mouHit:null,mouMenus:[]})){
    assert(!(key in frame.pilot));
    frame.pilot[key]=value;
  }
  // No phase prices or settlement monitor in this saved lineup.
  assert.equal(frame.pilot.phaseAccount,undefined);
  assert(!frame.people.some(p=>p.general==="msgs-14396-classic"));
  for(const [key,value] of Object.entries({xiaMask:0,xiaNext:0,xiaPrev:0,xiaHarm:0,xiaHits:[],xiaSkips:[],xiaMenus:[]})){
    assert(!(key in frame.pilot));
    frame.pilot[key]=value;
  }
  // Neither collection is present in #60. Restore all six mandatory
  // defaults in the old projection only after proving that no seat or
  // pending choice owns any credit, exemption or collection receipt.
  assert.equal(frame.pilot.collection,undefined);
  assert.equal(frame.pilot.collectionNotes,undefined);
  for(const person of frame.people){
    assert.equal(person.heldExempt,undefined);
    assert.equal(person.equipmentExits,undefined);
    assert(!["msgs-12405-classic","msgs-2475-classic"].includes(person.general));
  }
  for(const [key,value] of Object.entries({zhenExempt:[],zhenRemaining:[],chunLost:0,chunCost:0,chunPicked:[],chunTargets:[]})){
    assert(!(key in frame.pilot));
    frame.pilot[key]=value;
  }
  // The matrix receipt replaced two wire keys. No matrix owner was in
  // this fixture. Check both values and restore the exact old key names
  // before hashing the full frame against the original immutable digest.
  assert.equal(frame.decisionBranch,"");
  assert.equal(frame.decisionTarget,0);
  assert(!("rongBranch" in frame||"rongTarget" in frame));
  frame.rongBranch=frame.decisionBranch;
  frame.rongTarget=frame.decisionTarget;
  delete frame.decisionBranch;
  delete frame.decisionTarget;
  // The historical wire has no attached-card receipt. Verify the entire
  // extension from the original zones, command order and private reservation
  // before hashing every pre-existing field with the frozen #60 digest.
  const rev=frame.revision,people=frame.people,p=people[seat];
  const expectWindow=(id,stage,menu,given=[],taken=[])=>{
    assert.equal(frame.actor,seat);assert.equal(frame.prompt,2);assert.equal(frame.count,menu.length);
    assert.deepEqual(frame.pilot.field,{id,stage,bound:0,given,taken,menu});
    delete frame.pilot.field;
  };
  if([43,176,243,270].includes(rev)){
    expectWindow(1000005,"sample",people.flatMap((t,i)=>i!==seat&&t.life===0&&
      (t.hand.length||t.equipment.length)?[[i+1]]:[]));
  }else if([254,255,256].includes(rev)){
    const given=rev===254?[]:[69],taken=rev===256?[19]:[];
    const menu=rev===255?p.fields.map(id=>[id+1]):[...p.hand.filter(id=>!given.includes(id)).map(id=>[id+1]),[0]];
    expectWindow(1000006,"exchange",menu,given,taken);
  }else if([258,260,262,272].includes(rev)){
    const menu=people.flatMap((t,i)=>t.life===0?[...t.equipment,...t.delays].flatMap(
      id=>p.fields.map(card=>[card+1,i+1,id+1])):[]);
    expectWindow(1000006,"grant",[...menu,[]]);
  }else assert.equal("field" in frame.pilot,false);

}
assert.equal(canonicalDigest(previousTrace),legacyExpected.canonicalTraceSha256,"#60 original wire behavior changed");
const {rules:currentRules,...stateWithoutRules}=m.state;
assert.deepEqual(currentRules.labels.slice(0,stock.labels.length),stock.labels);
assert.equal(currentRules.labels.length,stock.labels.length+1);
assert.equal(canonicalDigest(stateWithoutRules),legacyExpected.canonicalStateWithoutRulesSha256,"#60 private state changed");
const previousViews=m.state.players.map((_,i)=>structuredClone(perspective(m.state,i)));
for(const view of previousViews){
  assert.equal(view.abilityTitles["rule#9"],"咆哮");
  delete view.abilityTitles["rule#9"];
}
assert.equal(canonicalDigest(previousViews),legacyExpected.canonicalViewsSha256,"#60 public behavior changed");
for(const upgraded of [restore(mode,legacySaved),await restoreAsync(mode,legacySaved)]){
  assert.deepEqual(upgraded.state,m.state,"#60 old save did not replay to the current state");
  assert.deepEqual(upgraded.moves,m.moves);
  assert.equal(encode(upgraded),saved);
}
assert.equal(digest(namedSave(m)),"906d18652d33ebb9730e2fee78fd6beb867007453410846f10d64d56b862eb50","#60 upgraded seed 0 save changed");
assert.equal(report.saveSha256,"053566a9e1a26d814f4d2871446ed08060460092abe1a8d0b054aac35d781a00","#60 skill-bound save changed");
report.legacyStock={sourceCommit:legacyExpected.sourceCommit,saveSha256:legacyExpected.saveSha256,
  wireFrames:previousTrace.moves.length+1,sync:true,async:true};
writeFileSync(".nsh/verify/"+guan+".candidate.json",JSON.stringify(report,null,2)+"\n");
console.log(report.moves,report.result,report.traceSha256,report.saveSha256);
reportPilot(mode,[trace]);

execFileSync(process.execPath,["tools/compare-preflight/guan-yue-wire.mjs"],{stdio:"inherit"});
