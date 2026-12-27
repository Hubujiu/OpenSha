import {newMatch} from "../engine/index.ts";
import {jinglueTrial} from "../standard/jinglue-pilot.ts";
import {jinglueVersion} from "../engine/abilities/jinglue.ts";
import {run} from "./probe-jinglue.mjs";
const mode=jinglueTrial(true),start=Date.now(),covered=new Set(),results=[];
for(let seed=0;seed<64&&results.length<20;seed++){
 if(!newMatch(mode,seed).state.draft?.pool.some(xs=>xs.some(x=>x.versionKey===jinglueVersion)))continue;
 for(const strategy of ["discard","end","use"]){
  const r=run(seed,strategy,false,true);
  results.push(r);console.log("jinglue-self-trial "+JSON.stringify(r));
  if(r.winner)for(const e of r.records.filter(x=>x.owner===x.holder)){
   if(e.kind==="mark")covered.add("self-mark");
   if(e.kind==="discard"&&e.prompt==="discard"&&e.beforeCount===e.afterCount&&e.moves.length===2&&e.moves[0].dst===1&&e.moves[1].src===1)covered.add("self-mandatory-return");
   if(e.kind==="end"&&!e.moves.length)covered.add("self-end-in-hand");
   if(e.kind==="nullify"&&e.prompt==="play")covered.add("self-use-nullify");
  }
 }
 if(["self-mark","self-mandatory-return","self-end-in-hand","self-use-nullify"].every(x=>covered.has(x)))break;
}
console.log("jinglue-self-summary "+JSON.stringify({elapsedMs:Date.now()-start,covered:[...covered],results}));
