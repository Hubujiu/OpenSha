// Optional long run after the proof suite. Exercise every seating of the
// four additions alongside different opponents. Each game is also restored
// from the command log and the complete trace is submitted to Lean.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {appendFileSync,mkdirSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {collectTrial} from "./verify-trials.mjs";

function* permutations(seats){
  if(!seats.length){yield [];return}
  for(const first of seats)for(const rest of permutations(seats.filter(s=>s!==first)))yield [first,...rest];
}
const four=["陆逊·神","吕布·神","司马懿·神","张辽·神"];
const guests=[["刘备·神","马超"],["张飞","曹操"],["孙尚香","貂蝉"],["司马懿","诸葛亮·神"],
  ["蔡文姬","太史慈"],["刘禅","左慈"],["关羽","曹操·神"],["甘夫人","陆逊"]];
const path=resolve(".nsh/verify/extra.trace.ndjson");
const runner=resolve("formal/.lake/build/bin",process.platform==="win32"?"rules.exe":"rules");
mkdirSync(".nsh/verify",{recursive:true});
writeFileSync(path,"");
let games=0,order=0;
const events=new Map();
for(const seats of permutations(four)){
  const names=seats.concat(guests[order++%guests.length]);
  for(const policy of ["mixed","bot","random"]){
    const {trace,outcome}=collectTrial(names,30100+games++,policy);
    for(const [name,count] of Object.entries(outcome.freq))events.set(name,(events.get(name)??0)+count);
    appendFileSync(path,JSON.stringify(trace)+"\n");
  }
}
assert.equal(games,72);
for(const skill of ["军略","摧克","绽火","狂暴","无谋","无前","神愤","忍戒","拜印","连破","夺锐","止啼",
    ...["鬼才","放逐","集智","制衡","完杀"].map(s=>"极略 · "+s)])
  assert.ok(events.has(skill),"Missing skill event "+skill);
execFileSync(runner,["laboratory",path],{stdio:"inherit",windowsHide:true});
