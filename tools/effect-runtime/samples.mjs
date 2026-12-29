import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
import {dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {captureGames} from "./games.mjs";

export const runtimeFile=fileURLToPath(new URL("../../.nsh/ci/reports/unified/tlc/runtime-effects.json",import.meta.url));

export function decode(edit){
  if(edit==="pop")return {op:"pop",index:0,jobs:[],keep:[]};
  const [[op,values]]=Object.entries(edit);
  const frames=values.jobs??(values.job?[values.job]:[]);
  return {op,index:values.index??0,jobs:frames.map(f=>f.ticket),keep:values.keep??[]};
}

function features(path){
  const names=new Set(),ids=new Map(path.pending.map(f=>[f.ticket,f.job.kind]));
  let before=path.initial;
  for(const {edit,expected,unwind} of path.steps){
    const {op,index,keep,jobs}=decode(edit);
    names.add(op);
    const fields=edit[op]??{};
    for(const frame of fields.jobs??(fields.job?[fields.job]:[])){
      ids.set(frame.ticket,frame.job.kind);
      names.add(op+"."+frame.job.kind);
    }
    if(op==="pop")names.add((unwind?"unwind.":"pop.")+ids.get(expected.delivered[0]));
    if(op==="insert"&&index<before.length&&jobs.length)names.add("interrupt");
    if(op==="retain"){
      if(keep.includes(false))names.add("drop");
      if(expected.pending.length>=2)names.add("order");
    }
    if(jobs.length>1)names.add("batch");
    before=expected.pending;
  }
  return [...names];
}

function negative(edit,length){
  switch(edit.op){
    case "replace":case "erase":return {...edit,index:length};
    case "insert":return {...edit,index:length+1};
    case "retain":return {...edit,keep:[...edit.keep,true]};
    case "pop":return {op:"erase",index:length,jobs:[],keep:[]};
    case "push":return {...edit,jobs:[...edit.jobs,0]};
    default:assert.fail(edit.op);
  }
}

function project(path){
  let pending=path.initial;
  const steps=path.steps.map(({edit,expected})=>{
    const e=decode(edit);
    const {pending:after,delivered}=expected;
    const bad=negative(e,pending.length);
    const tamper=e.op==="pop"?{pending:after,delivered:[]}:
      {pending:after.length>1?after.toReversed():[...after,0],delivered};
    pending=after;
    return {edit:e,after:{pending:after,delivered},bad,tamper};
  });
  return {initial:path.initial,steps};
}

// Replay whole bounded segments, keeping a checkpoint from each real
// game and witnesses of every observed (edit, job kind) pair, including
// removals under a suspended parent. The Lean comparison uses *all* paths.
export function samples({paths,games,versions}){
  const seen=new Set(),chosen=new Set(),byGame=[];
  for(const {game,seed,domain,scenario,formation,first,paths:count} of games){
    const selected=[];
    for(let i=first;i<first+count;i++){
      const row=paths[i],keys=features(row);
      if(!keys.some(k=>!seen.has(k))&&selected.length)continue;
      for(const key of keys)seen.add(key);
      chosen.add(i);
      selected.push(i);
    }
    assert.ok(selected.length,"Empty game "+seed);
    byGame.push({game,domain,scenario,formation,seed,segments:selected.length});
  }
  for(const goal of ["push","insert","replace","erase","retain","pop","interrupt","batch","order"])
    assert.ok(seen.has(goal),"Missing stack example "+goal);
  assert(![...seen].some(name=>name.endsWith(".undefined")));
  const result=[...chosen].map(i=>project(paths[i]));
  return {versions,byGame,features:[...seen].sort(),paths:result};
}

export function saveSamples(run){
  const data=samples(run);
  const text=JSON.stringify(data)+"\n";
  mkdirSync(dirname(runtimeFile),{recursive:true});
  writeFileSync(runtimeFile,text);
  return {sha256:createHash("sha256").update(text).digest("hex"),paths:data.paths.length,
    edits:data.paths.reduce((n,p)=>n+p.steps.length,0)};
}

if(import.meta.main)console.log("STACK_SAMPLES "+JSON.stringify(saveSamples(await captureGames())));
