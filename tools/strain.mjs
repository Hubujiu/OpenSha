// Deterministic integration runs, with an explicit pair at the head of
// each table. Sharing a table is not evidence of triggering a skill.
import assert from "node:assert/strict";
import { actors,laboratory } from "../standard/lab.ts";
import { act,checkState,createGame,perspective,chooseBotAction,restore,encode } from "../engine/index.ts";

export function seatPolicy(seed,policy="mixed",prefer) {
  let rng=(seed^0x48ca5341)>>>0;
  const dice=n=>{
    rng=(Math.imul(1664525,rng)+1013904223)>>>0;
    return Math.floor(n*rng/2**32);
  };
  return v=>prefer?.(v)??(policy==="random" || (policy==="mixed" && !dice(4))?v.actions[dice(v.actions.length)]:chooseBotAction(v));
}

export function playRoster(names,seed,policy="mixed",record,limit=3500,prefer) {
  const captain=names.findIndex(n=>["袁绍","张角","董卓","曹丕","刘禅","孙策","袁术·雷","孙亮","张绣"].includes(n));
  const scenario=laboratory(names,{captain:Math.max(0,captain)});
  let g=createGame(scenario,seed);
  const moves=[],freq={},choose=seatPolicy(seed,policy,prefer);
  checkState(g);
  if(record)record(g,null);
  try{
    while(g.result===null && moves.length<limit){
      const v=perspective(g,g.prompt.actor);
      const a=choose(v);
      moves.push(a);
      const before=g;
      g=act(g,a);
      checkState(g);
      if(record)record(g,a);
      for(const e of g.events)if(e.seq>before.sequence && e.type==="skill")freq[e.name]=(freq[e.name]??0)+1;
    }
    assert.notEqual(g.result,null,"Decision budget reached");
    if(record || seed%17===0)assert.deepEqual(restore(scenario,encode({state:g,moves})).state,g);
  }catch(error){
    console.error({names,seed,policy,step:moves.length,last:moves.slice(-6),
      prompt:g.prompt?.kind,title:g.prompt?.title,turn:g.turn.number});
    throw error;
  }
  return {seed,steps:moves.length,turns:g.turn.number,freq};
}

export function makeSeatList(a,b,seed,n=5) {
  const pool=actors.map(h=>h.name);
  const out=[pool[a],pool[b]];
  const candidates=pool.filter(name=>!out.includes(name));
  let rng=seed>>>0;
  while(out.length<n && candidates.length) {
    rng=(Math.imul(22695477,rng)+1)>>>0;
    out.push(candidates.splice(Math.floor(rng/2**32*candidates.length),1)[0]);
  }
  return out;
}

if(import.meta.main){
  const policy=process.argv[2]??"mixed",start=Number(process.argv[3]??0);
  const end=Number(process.argv[4]??Infinity);
  assert.ok(["mixed","random","bot"].includes(policy) && Number.isInteger(start) && start>=0 && start<end);
  let index=0,games=0,steps=0,longest={seed:0,steps:0},observed={};
  for(let i=0;i<actors.length;i++)for(let j=i+1;j<actors.length;j++){
    const seed=index++;
    if(seed<start || seed>=end)continue;
    const names=makeSeatList(seed%2?j:i,seed%2?i:j,seed,3+seed%6);
    const r=playRoster(names,seed,policy);
    games++;steps+=r.steps;
    if(r.steps>longest.steps)longest={seed,steps:r.steps};
    for(const [k,n] of Object.entries(r.freq))observed[k]=(observed[k]??0)+n;
  }
  assert.ok(games>0);
  console.log(JSON.stringify({policy,start,actors:actors.length,games,steps,longest,observed}));
}
