import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {spawnSync} from "node:child_process";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {project,certify,checkFrame} from "../engine/kernel.ts";
import {encode,restore,submit} from "../engine/match.ts";
import {chooseBotAction} from "../engine/bot.ts";
import {perspective} from "../engine/view.ts";
import {archivedPhase} from "../content/legacy-evidence.ts";
import {legacyTranscript,namedSave} from "./legacy-replay.mjs";
import {phaseSample} from "./phase-skip-samples.mjs";

const accepted=[],rejected=[],missing=[],older=[],saves=[];
const lines=xs=>xs.map(x=>JSON.stringify(x)+"\n").join("");
const digest=x=>createHash("sha256").update(x).digest("hex");
function negative(trace,label,edit,reason){
  const record=structuredClone(trace),last=record.moves.at(-1),before=record.moves.at(-2).next;
  certify(before,last.next,last.action);
  edit(last.next,last.action);
  assert.throws(()=>certify(before,last.next,last.action),reason,label);
  rejected.push({label,revision:before.revision,record});
}
function malformed(frame,label,edit){
  frame=structuredClone(frame);
  edit(frame);
  assert.throws(()=>checkFrame(frame),/missing or unsupported replay evidence/,label);
  missing.push({label,frame});
}
function inspect({match,trace},old){
  const save=encode(match);
  const restored=restore(match.state.scenario,save);
  assert.equal(encode(restored),save);
  assert.deepEqual(project(restored.state),trace.moves.at(-1).next);
  accepted.push(trace);
  if(!old)return;
  // The original boolean layout existed with both the unversioned and
  // versioned producers. No receipt can be inferred from a label.
  const unversioned=legacyTranscript(trace),prior=structuredClone(trace);
  const convert=(frame,old)=>Object.fromEntries(Object.entries(frame)
    .map(([k,v])=>k==="phaseWindow"?[archivedPhase,old[archivedPhase]]:[k,v]));
  prior.initial=convert(prior.initial,unversioned.initial);
  for(const [i,e] of prior.moves.entries())e.next=convert(e.next,unversioned.moves[i].next);
  accepted.push(unversioned,prior);
  older.push(prior);
  saves.push(namedSave(match));
}

const request=[100016,4],empty={request:[],answer:[]};
for(const edition of [0,1]){
  const {states,end}=phaseSample(edition);
  for(const [n,size] of [[29,5],[30,4],[31,3],[33,3],[35,2],[37,1]]){
    const g=states[n].state;
    assert.deepEqual([g.prompt.actor,g.players[2].general.name,g.players[2].hand.length,g.players[2].hp],
      [2,"吕蒙",size,4]);
    assert.deepEqual(g.turn.flags,n===37?["usedAttack"]:[]);
    const open=end(n),waiting=open.match.state,w=project(waiting).phaseWindow;
    if(n===37||!edition&&size<=4){
      assert.deepEqual(w,empty);
      assert.deepEqual([waiting.prompt.actor,waiting.prompt.title],[3,"洛神"]);
      inspect(open,!edition);
      continue;
    }
    assert.deepEqual(w,{request,answer:[]});
    assert.deepEqual([waiting.prompt.actor,waiting.prompt.title,waiting.prompt.options.length],[2,"克己",2]);
    if(n===29||n===30){
      negative(open.trace,"erase request",t=>t.phaseWindow.request=[],/offer phase skip/);
      negative(open.trace,"replace query",t=>t.phaseWindow.request[0]++,/phase request/);
      negative(open.trace,"replace phase",t=>t.phaseWindow.request[1]++,/phase request/);
      negative(open.trace,"attack before request",t=>t.flags.push("usedAttack"),/phase skip choice/);
      for(const edit of [o=>o.reverse(),o=>o[0].steps.splice(1,1),o=>o[1].steps[0].query++,
        o=>o[0].steps[0].name="克已",o=>o[1].target=0]){
        const clone=structuredClone(waiting);
        edit(clone.prompt.options);
        assert.throws(()=>project(clone),/Invalid phase query menu/);
      }
    }
    for(const i of [0,1]){
      const chosen=end(n,i),{match,trace}=chosen,after=match.state;
      assert.deepEqual(project(after).phaseWindow,{request:[],answer:[...request,2,i]});
      const events=after.events.slice(waiting.events.length);
      assert.equal(events.some(e=>e.type==="skill"&&e.name==="克己"&&e.actor===2),!i);
      assert.equal(events.some(e=>e.type==="skip"&&e.phase==="discard"&&e.actor===2),!i);
      if(i&&size>4)assert.deepEqual(after.prompt,{kind:"discard",actor:2,count:1});
      else assert.deepEqual([after.prompt.actor,after.prompt.title],[3,"洛神"]);
      const next=submit(match,chooseBotAction(perspective(after,after.prompt.actor)));
      assert.deepEqual(project(next.state).phaseWindow.answer,[]);
      negative(trace,"swap the chosen index",(_,a)=>a.choice=1-i,/phase request/);
      negative(trace,"erase choice",t=>t.phaseWindow.answer=[],/phase request/);
      if(n===30){
        for(let j=0;j<4;j++)negative(trace,"change receipt "+j,t=>t.phaseWindow.answer[j]++,/phase request/);
        const f=project(after);
        malformed(f,"no receipt",x=>delete x.phaseWindow.answer);
        malformed(f,"no request",x=>delete x.phaseWindow.request);
        malformed(f,"legacy and current",x=>x[archivedPhase]=false);
        malformed(f,"missing window",x=>delete x.phaseWindow);
        malformed(f,"extra field",x=>x.phaseWindow.unused=0);
      }
      inspect(chosen,!edition);
    }
  }

  const {trace}=phaseSample(edition,16);
  const [other,own]=trace.moves.slice(17);
  assert.deepEqual([other.action.actor,other.action.kind,other.action.costs,other.next.flags],[0,6,[21],[]]);
  assert.deepEqual([own.action.actor,own.action.kind,own.action.costs,own.next.flags],[2,6,[12],["usedAttack"]]);
  accepted.push(trace);
  if(edition)negative(trace,"owner's Duel response erased",t=>t.flags=[],/forgotten attack/);
}

// Pinned at 7adba414 by exporting the complete old pool-2 command paths,
// hand/discard/equipment movements, turn clock, phase authority and saves.
const channels=({revision,prompt,actor,count,owner,turn,phase,flags,keji,people,draw,discard,resolving,market,transfers,ticks})=>
  [revision,prompt,actor,count,owner,turn,phase,flags,keji,people,draw,discard,resolving,market,transfers,ticks];
assert.equal(digest(lines(older.map(({initial,moves})=>[channels(initial),
  moves.map(({action,next})=>[action,channels(next)])]))),"baefa1c1a52f9048064fe6a8acd19d00aacd5fd5464d0786941ac34b4bea43b5");
assert.equal(digest(saves.map(x=>x+"\n").join("")),"4bf74e3dd5623f9a102844fdaba71adc77b7ba018b738a8e71d3474e6c703bd8");

if(process.argv.includes("--proof")){
  const path=resolve(".nsh/verify/phase-skip");
  mkdirSync(path,{recursive:true});
  const run=(args,input,reason)=>{
    const exe=resolve("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""));
    const p=spawnSync(exe,args,{input,encoding:"utf8",windowsHide:true});
    if(p.error)throw p.error;
    assert.equal(p.status,reason?1:0,p.stderr);
    if(reason)assert.match(p.stderr,reason);
    return p.stdout.trim();
  };
  const traces=resolve(path,"prefix.ndjson");
  writeFileSync(traces,lines(accepted));
  const count=accepted.reduce((n,x)=>n+x.moves.length,0);
  assert.equal(run(["prefix",traces]),"Lean accepted "+accepted.length+" game prefixes, "+count+" submitted moves.");
  assert.equal(run(["negative","identity"],lines(rejected)),"rejected "+rejected.length);
  const fields=resolve(path,"fields.json");
  writeFileSync(fields,JSON.stringify({complete:[accepted[0].initial,accepted.at(-1).initial],missing}));
  assert.equal(run(["frame-fields",fields]),"checked 2 frames and rejected "+missing.length+" missing fields");
  for(const [edit,error] of [
    [x=>delete x[archivedPhase],/missing or mixed historical phase fields/],
    [x=>x.phaseWindow=empty,/missing or mixed historical phase fields/],
    [x=>x[archivedPhase]=true,/invalid historical phase request/],
  ]){
    const mixed=structuredClone(older[0]);
    edit(mixed.moves[0].next);
    const negative=resolve(path,"mixed.ndjson");
    writeFileSync(negative,lines([mixed]));
    run(["prefix",negative],null,error);
  }
}
console.log("PHASE_SKIP "+JSON.stringify({prefixes:accepted.length,commands:accepted.reduce((n,x)=>n+x.moves.length,0),
  mutations:rejected.length,wire:missing.length,historical:older.length}));
