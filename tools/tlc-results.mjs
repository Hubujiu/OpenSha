import assert from "node:assert/strict";

// Pin both the diagnostics and the exit classes of TLC 1.8.0. A parse
// failure, timeout, or a different invariant is never a counterexample.
export function summarizeTlc(test,status,output){
  const text=output.replaceAll("\r\n","\n");
  const lines=text.split("\n");
  const diagnostic=lines.filter(s=>/^Error: (Invariant |Temporal property |Action property )/.test(s));
  const property=test.action??test.temporal??test.failure;
  const details=()=>test.name+"\n"+text.slice(0,2500)+"\n"+text.slice(-1400);
  if(test.action){
    assert.equal(status,13,details());
    assert.deepEqual(diagnostic,["Error: Action property "+property+" is violated."],details());
  }else if(test.temporal){
    assert.equal(status,13,details());
    assert.deepEqual(diagnostic,["Error: Temporal property "+property+" was violated."],details());
    assert.match(text,/^(State \d+: Stuttering|Back to state \d+:)/m,details());
  }else if(test.failure){
    assert.equal(status,12,details());
    assert.deepEqual(diagnostic,["Error: Invariant "+property+" is violated."],details());
  }else{
    assert.equal(status,0,details());
    assert.ok(text.includes("Model checking completed. No error has been found."),details());
    assert.ok(text.includes("Finished checking temporal properties"),"Liveness was not checked");
    assert.equal(diagnostic.length,0,details());
  }
  const last=[...text.matchAll(/^([\d,]+) states generated, ([\d,]+) distinct states found, ([\d,]+) states left on queue\./gm)].at(-1);
  assert.ok(last,"No final state count for "+test.name);
  const [generated,distinct,left]=last.slice(1).map(s=>Number(s.replaceAll(",","")));
  assert.ok(distinct>1&&distinct<=generated,"No nontrivial exploration for "+test.name);
  if(!property)assert.equal(left,0,"Incomplete enumeration of "+test.name);
  const outcome=test.witness?"reachable":property?"expected counterexample":"passed";
  return {module:test.model.name,name:test.name,outcome,invariant:test.failure??null,
    temporal:test.temporal??null,action:test.action??null,generated,distinct};
}
