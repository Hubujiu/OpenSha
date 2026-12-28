// SPDX-License-Identifier: GPL-3.0-only
import test from "node:test";
import assert from "node:assert/strict";
import {execute} from "./replay.mjs";
import {digest,lock} from "./source.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const repo=process.env.NONAME_REPLAY_REPO,source=process.env.NONAME_REPLAY_SOURCE||null;
const actions=[
 {op:"deck",cards:["c1","c2","c3","c4","c5","c6"]},
 {op:"shuffle"},
 {op:"sample",count:2},
 {op:"choose",exclude:["c1","c3"]},
 {op:"draw",count:2},
 {op:"rand",min:1,max:6},
 {op:"rand",min:10,max:null},
 {op:"id"},
 {op:"id"},
 {op:"time"},
 {op:"pause",at:1400},
 {op:"time"},
 {op:"unpause",delayed:100},
 {op:"utc"},
 {op:"create",name:"root",parent:null},
 {op:"push",name:"root"},
 {op:"create",name:"child",parent:"root"},
 {op:"event-set",name:"child",key:"choice",value:"c2"},
 {op:"create",name:"sibling",parent:"root"},
 {op:"push",name:"child"},
 {op:"pop"},
 {op:"push",name:"sibling"},
 {op:"pop"}
];
const match={matchId:"fixture-native-boundary",initial:{globalId:0,startTime:1000,delayed:20},inputs:actions.map((a,seq)=>({seq,actor:seq%2?"p2":"p1",...a}))};
const make=()=>{const randomValues=[.9,.1,.5,.2,.7,.3,.8,.4,.6,.05,.95,.125,.875,.25,.75];let p=0,t=0;return {random:()=>{assert.ok(p<randomValues.length);return randomValues[p++]},clock:()=>[1300,1500,1600][t++]};};
const run=(more={})=>execute({repo,source,match,...more});
const rehash=x=>{x.digest=digest(JSON.stringify({identity:x.identity,entries:x.entries}));return x;};
test("strict input boundary rejects unsupported action",async()=>{
 const invalid=structuredClone(match);invalid.inputs[0].op="network";
 await assert.rejects(run({match:invalid,...make()}));
});
test("pinned real source record and replay exact ordered draws, time, state, IDs and parent-linked events",{skip:!repo},async()=>{
 const recorded=await run(make());
 const replayed=await run({expected:recorded,random:()=>assert.fail("live RNG used in replay"),clock:()=>assert.fail("live clock used in replay")});
 assert.deepEqual(recorded,replayed);
 const results=Object.fromEntries(recorded.entries.filter(e=>e.kind==="result").map(e=>[e.step,e.value]));
 assert.deepEqual(results[1],["c4","c2","c5","c3","c1","c6"]);
 assert.deepEqual(results[2],["c2","c6"]);assert.equal(results[3],"c2");
 assert.deepEqual(results[4],["c3","c4"]);
 assert.equal(results[5],6);assert.equal(results[6],1);
 assert.equal(results[7],"887500010");assert.equal(results[8],"325000011");
 assert.equal(results[9],280);assert.equal(results[10],380);assert.equal(results[11],380);assert.equal(results[12],400);assert.equal(results[13],1600);
 const last=recorded.entries.at(-1).value;
 assert.equal(last.globalId,2);assert.deepEqual(last.hand,["c3","c4"]);
 assert.deepEqual(last.events.map(e=>[e.name,e.parent,e.next]),[["root",null,["child","sibling"]],["child","root",[]],["sibling","root",[]]]);
 assert.deepEqual(last.events[1].set,[["choice","c2"]]);assert.deepEqual(last.manager.stack,["root"]);
 const publications=recorded.entries.filter(e=>e.kind==="event-publish").map(e=>e.value);
 assert.deepEqual(publications.map(e=>[e.current,e.previous]),[["root",null],["child","root"],["root","child"],["sibling","root"],["root","sibling"]]);
 assert.equal(recorded.fullMatchAccepted,false);
 console.log(JSON.stringify({digest:recorded.digest,entries:recorded.entries.length,random:recorded.entries.filter(e=>e.kind==="random").length,clock:recorded.entries.filter(e=>e.kind==="clock").length,publications:publications.length,fullMatchAccepted:false}));
});
test("tampered draw, clock, input, checkpoint, event order, missing and extra tape fail closed",{skip:!repo},async()=>{
 const original=await run(make());
 const mutate=(f)=>{const x=structuredClone(original);f(x);return rehash(x);};
 const random=original.entries.findIndex(e=>e.kind==="random"),clock=original.entries.findIndex(e=>e.kind==="clock"),checkpoint=original.entries.findIndex(e=>e.kind==="checkpoint"),event=original.entries.findIndex(e=>e.kind==="event-publish");
 const variants=[
  mutate(x=>x.entries[random].value=.01),mutate(x=>x.entries[clock].value+=7),mutate(x=>x.entries[checkpoint].value.globalId+=1),mutate(x=>x.entries[event].value.previous="bad"),
  mutate(x=>x.entries.splice(random,1)),mutate(x=>x.entries.push({ordinal:x.entries.length,step:22,kind:"random",value:.2})),
  mutate(x=>[x.entries[event],x.entries[event+1]]=[x.entries[event+1],x.entries[event]])
 ];
 for(const expected of variants)await assert.rejects(run({expected}));
 const mismatch=structuredClone(match);mismatch.inputs[0].actor="other";await assert.rejects(run({match:mismatch,expected:original}),/match\/source identity mismatch/);
 const corrupt=structuredClone(original);corrupt.entries[random].value=.01;await assert.rejects(run({expected:corrupt}),/tape digest mismatch/);
 const live=await run({random:Math.random,clock:()=>Date.now()});assert.deepEqual(await run({expected:live}),live);
});

test("fixed source tampering and unknown native parent are not accepted",{skip:!repo},async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"noname-replay-bad-"));
 try{
  const first=path.join(dir,lock.files[0].path);fs.mkdirSync(path.dirname(first),{recursive:true});fs.writeFileSync(first,"inert invalid source bytes");
  await assert.rejects(execute({repo,source:dir,match,...make()}));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
 const changed=structuredClone(match);changed.inputs[16].parent="missing";
 await assert.rejects(run({match:changed,...make()}),/unknown parent/);
 const initial=structuredClone(match);initial.initial.globalId=1;
 const receipt=await run(make());await assert.rejects(run({match:initial,expected:receipt}),/match\/source identity mismatch/);
});
