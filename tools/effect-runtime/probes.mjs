import assert from "node:assert/strict";
import {recorder} from "./record.mjs";
import {fixtures} from "./witnesses.mjs";

// Exercise the *same* entry points and isolated corruptions for the less
// frequent shapes (including training and contest payloads). All labels
// in the result explicitly distinguish probes from game observations.
export function probeVariants(host,contractFor,identify){
  const record=recorder(host,contractFor);
  const tally=new Set(),labels=[],probes=[];
  for(const {label,g,e} of fixtures()){
    const p=host.port;
    try{
      record.play(()=>{
        assert.equal(p.enqueueEffects(g,e),1);
        assert.equal(p.peekEffect(g),e);
        assert.equal(p.popEffect(g),e);
        assert.deepEqual(g.stack,[]);
      });
    }catch(cause){throw Error("Shape probe "+label,{cause})}
    labels.push(label);
    if(identify)probes.push({label,...identify(e)});
    tally.add(e.kind);
  }
  const samples=record.report();
  assert.equal(tally.size,149);
  assert.equal(labels.length,312);
  assert.equal(samples.paths.length,labels.length);
  assert.ok(samples.counts.nested>0,"Uncovered payment continuations");
  return {...samples,labels,probes};
}
