// Test-only interposition at an ES module boundary. Never rewrite the
// reducer, its arguments, return values or the production source tree.
import assert from "node:assert/strict";
import {registerHooks} from "node:module";

const url=new URL("../../engine/atomic/stack.ts",import.meta.url).href;
const raw=url+"?observed-original";
const entryPoints=["enqueueEffects","insertEffects","replaceEffect","retainEffects","removeEffect",
  "peekEffect","popEffect","requireImmediate"];

let observer;
export function around(api,method,args){
  return observer?observer(api,method,args):api[method](...args);
}

export async function loadObservedHost(){
  const hits=[];
  const hooks=registerHooks({
    load(id,context,next){
      if(id!==url)return next(id,context);
      hits.push(id);
      return {shortCircuit:true,format:"module",source:[
        'import * as api from '+JSON.stringify(raw)+';',
        'import {around} from '+JSON.stringify(import.meta.url)+';',
        ...entryPoints.map(n=>'export const '+n+'=(...args)=>around(api,"'+n+'",args);'),
      ].join("\n")};
    },
  });
  try{
    // Load in a fresh node process. An accidental static import would make
    // the run silently observe only some modules unless we check this.
    const matches=await import("../../engine/match.ts");
    assert.deepEqual(hits,[url],"Port was already cached or the reducer bypassed it");
    const original=await import(raw);
    assert.deepEqual(Object.keys(original).sort(),[...entryPoints].sort(),"Unobserved port export");
    return {matches,original,port:await import(url)};
  }finally{hooks.deregister();}
}

export function observing(record,run){
  assert.equal(observer,undefined,"Overlapping traces");
  observer=record;
  try{return run()}finally{observer=undefined}
}
