import assert from "node:assert/strict";
import {execFileSync,spawnSync} from "node:child_process";
import {writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {canCover} from "../engine/abilities/authority.ts";

export function verifySelections(runner,work) {
  const path=resolve(work,"targets.ndjson"),bad=resolve(work,"targets-bad.ndjson");
  const examples=[];
  function visit(weights,expand=true) {
    const total=weights.reduce((a,b)=>a+Math.abs(b),0);
    const offset=weights.reduce((a,b)=>a+Math.min(b,0),0);
    const possible=Array.from({length:total+2},(_,n)=>canCover(weights,n+offset));
    assert.ok(possible[0] && possible[total] && !possible[total+1]);
    const actual=new Set([0]);
    for(const n of weights)for(const k of [...actual])actual.add(k+n);
    assert.deepEqual(possible,possible.map((_,i)=>actual.has(i+offset)));
    examples.push({weights,possible});
    if(expand && weights.length<6)for(let n=weights.at(-1)??1;n<=8;n++)visit([...weights,n]);
  }
  visit([]);
  for(let low=-12;low<=0;low++)for(let i=0;i<=7;i++)for(let j=0;j<=8;j++)
    visit([low,i,j,3,4],false);
  for(let n=7;n<=10;n++)for(let i=1;i<=80;i++)
    visit(Array.from({length:n},(_,j)=>1+((i*13+j*17+i*j)%10)));
  writeFileSync(path,examples.map(e=>JSON.stringify(e)).join("\n")+"\n");
  execFileSync(runner,["selections",path],{stdio:"inherit",windowsHide:true});
  for(const example of [
    {weights:[-1,0,3],possible:[true,false,true,false,true,false]},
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
  console.log("Lean rejected 5 altered target tables.");
}
