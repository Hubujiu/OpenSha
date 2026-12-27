// The independent Lean input contains locations and hidden metadata and
// belongs under .nsh only. No idle game dumps are bundled with the client.
import { writeFileSync, appendFileSync, readFileSync } from "node:fs";
import {negativeReplays} from "./negative-replays.mjs";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import assert from "node:assert/strict";
import { contest,contestById,modes } from "../standard/contest.ts";
import { act,chooseBotAction,createGame,perspective,checkState,restore,encode } from "../engine/index.ts";
import {rankedById} from "../standard/ranked.ts";
import {inspectRanked} from "./verify-ranked.mjs";
import { contestFrame } from "../engine/contest/check.ts";

function replay(scenario,seed,inputs) {
  let g=createGame(scenario,seed);
  const record={mode:scenario.contest,initial:contestFrame(g),steps:[]};
  const moves=[];
  checkState(g);
  while(inputs ? g.revision<inputs.length : g.prompt && g.revision<20000) {
    const a=inputs ? inputs[g.revision] : chooseBotAction(perspective(g,g.prompt.actor));
    moves.push(a);
    g=act(g,a);
    checkState(g);
    record.steps.push({actor:a.actor,stamp:a.at,moves:g.transfers,next:contestFrame(g)});
  }
  if(!inputs) assert.notEqual(g.result,null,scenario.id);
  assert.deepEqual(restore(scenario,encode({state:g,moves})).state,g);
  return record;
}

export function inspectContest(runner,work,file,pack) {
  const text=readFileSync(file,"utf8");
  if(text.length>12000000) throw new Error("Save too large");
  const id=JSON.parse(text).scenario;
  const ranked=rankedById(id);
  if(ranked){
    assert.equal(pack,undefined,"Ranked pilot requires standard rules");
    return inspectRanked(runner,work,ranked,text);
  }
  const scenario=contestById(id,pack);
  assert.ok(scenario,"Unknown contest");
  const m=restore(scenario,text);
  const path=resolve(work,"contest-save.trace.ndjson");
  writeFileSync(path,JSON.stringify(replay(scenario,m.state.seed,m.moves))+"\n");
  execFileSync(runner,[m.state.result===null?"contest-prefix":"contest",path],{stdio:"inherit"});
}

export function verifyContests(runner,work) {
  const path=resolve(work,"contests.trace.ndjson");
  const batch=negativeReplays(runner,"contest");
  function reject(record,name,change) {
    const copy=structuredClone(record);
    change(copy);
    batch.add(name,copy);
  }
  writeFileSync(path,"");
  for(const mode of modes) {
    const scenario=contest(mode);
    const r=replay(scenario,mode==="relay"?9:1);
    appendFileSync(path,JSON.stringify(r)+"\n");
    if(mode==="duel") {
      reject(r,"wrong actor",v=>v.steps[0].actor=8);
      reject(r,"stale command",v=>v.steps[0].stamp++);
      reject(r,"revision",v=>v.steps[0].next.revision+=3);
      reject(r,"wrong card owner",v=>v.steps.at(-1).next.locations[0]=70);
      reject(r,"false transfer",v=>v.steps.find(s=>s.moves.length).moves[0].src=1);
      reject(r,"double debit",v=>{const m=v.steps.find(s=>s.moves.length).moves;m.splice(1,0,m[0])});
      reject(r,"lost winners",v=>v.steps.at(-1).next.winners=[]);
      reject(r,"extra command after victory",v=>v.steps.push(v.steps.at(-1)));
      reject(r,"unfinished record",v=>v.steps.pop());
      reject(r,"team change",v=>v.steps[2].next.seats.reverse());
      reject(r,"invalid health",v=>v.steps[0].next.seats[0].hp=100);
      reject(r,"unlogged injury inside valid bounds",v=>v.steps.find(s=>!s.next.draft).next.seats[0].hp--);
      reject(r,"fabricated health delta",v=>v.steps.find(s=>!s.next.draft).next.seats[0].changes.push({kind:1,amount:1}));
      reject(r,"new first seat",v=>v.steps[0].next.first=1-v.initial.first);
      reject(r,"foreign hero",v=>v.steps.find(s=>!s.next.draft).next.seats[1].general="不存在");
    }
    if(mode==="banner") reject(r,"new commanders",v=>v.steps[1].next.leaders.reverse());
    if(mode==="fort") {
      reject(r,"both armored seats assigned to one side",v=>{
        const old=[0,1,1,0,0,1,1,0];
        for(const [offset,side] of old.entries())v.initial.seats[(v.initial.first+offset)%8].team=side;
      });
      reject(r,"two consecutive opening turns for one side",v=>{
        const order=v.initial.order;
        [order[1],order[2]]=[order[2],order[1]];
      });
    }
    if(mode==="chess") {
      reject(r,"duplicate cell",v=>{v.initial.cells[0]=v.initial.cells[1]});
      reject(r,"out of bounds",v=>v.steps[1].next.cells[0]=25);
      reject(r,"walking through units",v=>{
        const step=v.steps.find(e=>!e.next.draft&&e.next.round===1);
        step.next.cells[step.actor]=12;
      });
      reject(r,"swapping turns",v=>v.steps[1].next.order.reverse());
      reject(r,"cursor mismatch",v=>v.steps.find(e=>e.next.round===1).next.cursor=3);
    }
    if(mode==="auction") {
      reject(r,"inflated bid",v=>v.initial.offers=[4]);
      reject(r,"decreasing bid",v=>v.initial.offers=[2,1,0]);
      reject(r,"altered bid history",v=>v.steps[1].next.offers=[3]);
    }
    if(mode==="siege") {
      reject(r,"extra protection",v=>v.initial.bonds++);
      reject(r,"invented betrayal",v=>v.steps[1].next.betrayal=[0,1]);
    }
    if(mode==="command")reject(r,"captains from the wrong seats",v=>v.initial.leaders[0]=(v.initial.first+1)%6);
    if(mode==="race") reject(r,"duplicated trophy",v=>v.steps[2].next.seats[0].tokens++);
    if(mode==="relay") {
      const afterDraft=v=>v.steps.filter(s=>!s.next.draft)[1].next.seats;
      reject(r,"extra reserve",v=>afterDraft(v)[0].reserve.push("forged"));
      reject(r,"vanishing reserve",v=>afterDraft(v)[0].reserve.shift());
      reject(r,"stolen reserve",v=>{
        const [a,b]=afterDraft(v);
        [a.reserve,b.reserve]=[b.reserve,a.reserve];
      });
      reject(r,"reordered reserve",v=>afterDraft(v)[1].reserve.reverse());
      reject(r,"substitution without death",v=>{
        const seats=afterDraft(v);
        seats[0].general=seats[0].reserve.shift();
      });
      reject(r,"resurrection",v=>{
        const prev=v.steps.find(s=>s.next.seats.some(f=>f.entering));
        const f=prev.next.seats.find(f=>f.entering);
        f.life=0;f.hp=1;
      });
    }
    if(mode==="court") reject(r,"hidden lord changed",v=>v.steps[2].next.seats[0].lord=!v.steps[2].next.seats[0].lord);
    if(mode==="tandem") reject(r,"lost partner",v=>v.steps.at(-1).next.seats[1].partner="");
  }
  const rejections=batch.finish();
  execFileSync(runner,["contest",path],{stdio:"inherit"});
  console.log("Lean rejected "+rejections+" modified contest records.");
}
