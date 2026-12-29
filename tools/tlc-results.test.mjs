import assert from "node:assert/strict";
import test from "node:test";
import {summarizeTlc} from "./tlc-results.mjs";

const model={name:"Queue"},positive={name:"positive",model};
const negative={name:"omitted-check",failure:"Order",model};
const unfair={name:"unfair",temporal:"Drained",model};
const totals="2,001 states generated, 1,592 distinct states found, 0 states left on queue.";
const done="Finished checking temporal properties in 00s\r\nModel checking completed. No error has been found.\r\n"+totals;
const broken="Error: Invariant Order is violated.\n"+totals;
const stalled="Error: Temporal property Drained was violated.\nState 3: Stuttering\n"+totals;

test("TLC complete traversal records the final counts, including Windows output",()=>{
  assert.equal(summarizeTlc(positive,0,done).distinct,1592);
  for(const text of [done.replace("0 states left","3 states left"),done.split("\r\n").slice(1).join("\n"),
    done.replace(totals,"Progress(3) "+totals),done.replace("1,592","1")])
    assert.throws(()=>summarizeTlc(positive,0,text));
});
test("TLC counterexamples and reachability require the named violation and exact exit class",()=>{
  assert.equal(summarizeTlc(negative,12,broken).outcome,"expected counterexample");
  assert.equal(summarizeTlc({...negative,witness:true},12,broken).outcome,"reachable");
  for(const code of [0,1,13,null])assert.throws(()=>summarizeTlc(negative,code,broken));
  assert.throws(()=>summarizeTlc(negative,12,broken.replace("Order","Ownership")));
  assert.throws(()=>summarizeTlc(negative,12,broken+"\nError: Invariant X is violated."));
});
test("TLC liveness control must show a named stuttering or looping behavior",()=>{
  for(const text of [stalled,stalled.replace("State 3: Stuttering","Back to state 2: <Step>")])
    assert.equal(summarizeTlc(unfair,13,text).temporal,"Drained");
  assert.throws(()=>summarizeTlc(unfair,13,stalled.replace("State 3: Stuttering","")));
  assert.throws(()=>summarizeTlc(unfair,13,stalled.replace("Drained","Replied")));
  assert.throws(()=>summarizeTlc(unfair,12,broken));
});
test("TLC recovery action checks distinguish an incorrect save from nontermination",()=>{
  const reset={name:"reset",action:"RecoverExact",model};
  const result="Error: Action property RecoverExact is violated.\n"+totals;
  assert.equal(summarizeTlc(reset,13,result).action,"RecoverExact");
  assert.throws(()=>summarizeTlc(reset,13,stalled));
});
