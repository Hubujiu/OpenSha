import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {canCover} from "../engine/abilities/authority.ts";

export function verifySelections(runner,work) {
  const path=resolve(work,"targets.ndjson"),bad=resolve(work,"targets-bad.ndjson");
  const examples=[];
  function visit(weights) {
    const total=weights.reduce((a,b)=>a+b,0);
    const possible=Array.from({length:total+2},(_,n)=>canCover(weights,n));
    assert.ok(possible[0] && possible[total] && !possible[total+1]);
    const actual=new Set([0]);
    for(const n of weights)for(const k of [...actual])actual.add(k+n);
    assert.deepEqual(possible,possible.map((_,i)=>actual.has(i)));
    examples.push({weights,possible});
    if(weights.length<6)for(let n=weights.at(-1)??1;n<=8;n++)visit([...weights,n]);
  }
  visit([]);
  for(let n=7;n<=10;n++)for(let i=1;i<=80;i++)
    visit(Array.from({length:n},(_,j)=>1+((i*13+j*17+i*j)%10)));
  writeFileSync(path,examples.map(e=>JSON.stringify(e)).join("\n")+"\n");
  execFileSync(runner,["selections",path],{stdio:"inherit",windowsHide:true});
  for(const example of [
    {weights:[2],possible:[true,true,true,false]},
    {weights:[1,1],possible:[true,true,false,false]},
    {weights:[2,2],possible:[true,false,true,false,true,true]},
    {weights:[1,4],possible:[true,true,false,false,true]},
  ]) {
    writeFileSync(bad,JSON.stringify(example)+"\n");
    const r=spawnSync(runner,["selections",bad],{windowsHide:true,encoding:"utf8"});
    assert.equal(r.status,1);
    assert.match(r.stderr,/selection rejected/);
  }
  console.log("Lean rejected 4 altered target tables.");
}
