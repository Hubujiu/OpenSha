import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {newMatch,submit,restore,encode} from "../../engine/match.ts";
import {identity} from "../../standard/identity.ts";
import {sealScenario} from "../../engine/ruleset/pack.ts";
import {huHero,huSkill,huHostId} from "../../engine/abilities/huban-binding.ts";
import {chooseBotAction,perspective,legalActions} from "../../engine/index.ts";
import {checkHu} from "../../engine/abilities/huban-check.ts";
const base=identity(5);
const scenario=sealScenario({...base,id:huHostId,identity:{roles:base.identity.roles,generals:[
 ...base.identity.generals.slice(0,14),{...huHero,skills:[huSkill.key]}]}});
const hash=x=>createHash("sha256").update(x).digest("hex");
function projection(before,next,action){
 return {revision:next.revision,action,
  prompt:before.prompt,beforeStack:before.stack,afterStack:next.stack,
  ward:next.huban??null,hits:next.huHits??[],hp:next.changes,
  status:next.edits,transfers:next.transfers,events:next.events.filter(e=>e.seq>before.sequence)};
}
// A trusted engine reconstructs all per-step artifacts from scenario+seed+canonical actions.
// This checks deterministic provenance, NOT independent verification of engine semantics.
function verifyRows(save,claimed){
 const decoded=restore(scenario,save);
 let m=newMatch(scenario,decoded.state.seed);
 assert.equal(claimed.length,decoded.moves.length);
 for(const [i,a] of decoded.moves.entries()){
  const before=m.state;m=submit(m,a);
  assert.deepEqual(claimed[i],projection(before,m.state,m.moves.at(-1)),"replay origin at "+(i+1));
 }
 assert.deepEqual(m.state,decoded.state);
 assert.equal(encode(m),save);
 return m;
}
let replayMoves=0,blocked=0,consistentCounterexample=0;
for(const seed of [0,5,11]){
 let m=newMatch(scenario,seed),rows=[],forgedRows;
 function advance(action){
  const before=m.state;m=submit(m,action);
  rows.push(projection(before,m.state,m.moves.at(-1)));
  if(before.huban?.ward===null&&m.state.huban?.ward!==null){
   // Genuine action is the initial guard choice. There is no damaging event.
   assert.equal((m.state.huHits??[]).length,0);
   const falseNext=structuredClone(m.state),owner=falseNext.huban.actor,ward=falseNext.huban.ward;
   // Demonstrate why a self-consistent receipt alone is insufficient.
   falseNext.huban.marks=1;
   const start=falseNext.sequence,seq=start+1;
   falseNext.events.push({type:"skill",actor:owner,name:huSkill.title,origin:{versionKey:huHero.versionKey,sourceId:"printed",skillId:huSkill.id,branchId:"prevent"},seq,turn:falseNext.turn.number});
   falseNext.sequence=seq;
   falseNext.huHits=[{start,seq,target:ward,source:null,raw:1,resolved:1,shieldBefore:0,absorbed:0,armor:null,armorUsed:false,fire:false,final:1,prevented:true,hpIndex:0}];
   // Existing local consistency checker accepts this forged but consistent tuple.
   checkHu(before,falseNext,action);consistentCounterexample++;
   forgedRows=structuredClone(rows);
   forgedRows[forgedRows.length-1]=projection(before,falseNext,action);
   assert.throws(()=>verifyRows(encode(m),forgedRows),/replay origin/);blocked++;
   console.log(JSON.stringify({seed,step:m.state.revision,selfConsistentForgeryAccepted:true,canonicalReplayRejected:true,actionType:action.type,genuineHits:0}));
  }
 }
 while(m.state.prompt?.kind==="draft"){
  const g=m.state,v=perspective(g,g.prompt.actor),ix=v.candidates.findIndex(h=>h.versionKey===huHero.versionKey);
  advance(ix>=0?legalActions(g).find(a=>a.type==="choose"&&a.index===ix):chooseBotAction(v));
 }
 advance(legalActions(m.state).at(-1));
 for(let n=0;n<450&&!m.state.result;n++)advance(chooseBotAction(perspective(m.state,m.state.prompt.actor)));
 assert.ok(m.state.result);
 const save=encode(m);
 assert.deepEqual(verifyRows(save,rows).state,m.state);
 replayMoves+=rows.length;
 // Retain no private hand contents outside the diagnostic process.
 console.log(JSON.stringify({seed,moves:rows.length,terminal:m.state.result,canonicalReplay:"exact",saveSha256:hash(save),witnessSha256:hash(JSON.stringify(rows))}));
}
assert.equal(consistentCounterexample,3);assert.equal(blocked,3);
console.log(JSON.stringify({replayMoves,consistentCounterexample,blocked}));
