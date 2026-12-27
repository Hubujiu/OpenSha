import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";

// Feed bounded batches over the pipe. No temporary malformed saves, and
// no confusing a parser failure or an abnormal exit with a rejection.
export function verifyNegativeProtocol(runner,valid){
  const row=record=>JSON.stringify({label:"control",record,revision:null})+"\n";
  const invalid=row({...valid,steps:[]});
  for(const [input,expect] of [
    ["",/empty negative set/],["{\n",/offset/],[row({}),/Counterexample/],
    [row(valid),/invalid counterexample 1/],[invalid+row(valid),/invalid counterexample 2/],
  ]){
    const result=spawnSync(runner,["negative","laboratory"],{input,encoding:"utf8",windowsHide:true,timeout:30_000});
    assert.equal(result.status,1,"Expected controlled failure");
    assert.match(result.stderr,expect);
  }
}

export function negativeReplays(runner,kind){
  let parts=[],bytes=0,count=0;
  function flush(){
    if(!parts.length)return;
    const result=spawnSync(runner,["negative",kind],{
      input:parts.join(""),encoding:"utf8",windowsHide:true,timeout:120_000,
    });
    if(result.error)throw result.error;
    assert.equal(result.status,0,kind+" counterexamples: "+(result.stderr||result.signal||result.status));
    assert.equal(result.stdout.trim(),"rejected "+parts.length,kind+" missing verdict");
    count+=parts.length;
    parts=[];bytes=0;
  }
  return {
    add(label,record,revision=null){
      const row=JSON.stringify({label,revision,record})+"\n";
      const size=Buffer.byteLength(row);
      if(bytes+size>4*1024*1024)flush();
      parts.push(row);bytes+=size;
    },
    finish(){
      flush();
      assert.ok(count>0,"Empty negative test set");
      return count;
    },
  };
}
