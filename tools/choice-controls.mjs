import {inReturn,returnMatches} from "../engine/atomic/gift-return.ts";
import {giftActionMatches} from "../engine/atomic/gift-action.ts";
import {requestMatches} from "../engine/atomic/gift-phase.ts";
import {offerMatches} from "../engine/atomic/offer-check.ts";
import {refundTransition} from "../engine/atomic/refund-check.ts";
import {counterMatches} from "../engine/atomic/counter-check.ts";
import {stockMatches} from "../engine/atomic/stock-check.ts";
import {delayMatches} from "../engine/atomic/delay-check.ts";
import {judgmentMatches} from "../engine/atomic/judgment-check.ts";
import {suitMatches} from "../engine/atomic/suit-check.ts";
import {claimMatches} from "../engine/atomic/claim-check.ts";
import {phaseMatches} from "../engine/atomic/phase-check.ts";
import {spawnSync} from "node:child_process";
import {writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {collectionMatches} from "../engine/atomic/collection-check.ts";
import {certify} from "../engine/kernel.ts";

// Keep the entire authenticated prefix and the original ledger. Substitute
// another legal local index, so checking only bounds cannot reject the trace.
export const checkOfferChoices=(trace,label,probes)=>checkChoices(trace,label,probes,"offer",
  /Paid selection, response and settlement authority/,/invalid paid selection, response or settlement/);
export const checkFieldChoices=(trace,label,probes)=>checkChoices(trace,label,probes,"field",
  /Attached card choice and settlement authority/,/invalid attached card choice or settlement/);
export const checkGiftChoices=(trace,label,probes)=>checkChoices(trace,label,probes,"giftChoice",
  /Gift request or exact payment/,/invalid gift history or reward/);
export const checkReactionChoices=(trace,label,probes)=>checkChoices(trace,label,probes,"reaction",
  /Reaction choice or history/,/invalid reaction choice or history/);
export function checkReserveChoices(trace,label,probes){
  const windows=trace.moves.flatMap(({next},i)=>next.pilot.reserve&&next.count>1?[[i+1,next.pilot.reserve.stage]]:[]);
  for(const [revision,stage] of probes)assert(windows.some(([i,k])=>i===revision&&k===stage),label+"/"+stage);
  checkChoices(trace,label,windows,"reserve",/Reserve choice or history/,/invalid reserve choice or history/);
}
export function checkRewardChoices(trace,label,probes){
  const windows=trace.moves.flatMap(({next},i)=>next.pilot.reward?.stage?[[i+1,next.pilot.reward.stage]]:[]);
  for(const [revision,stage] of probes)assert(windows.some(([i,k])=>i===revision&&k===stage),label+"/"+stage);
  for(const [revision,stage] of windows){
    const s=trace.moves[revision-1].next,t=trace.moves[revision].next;
    const first=t.people[s.actor].patients.length>s.people[s.actor].patients.length;
    // A changed list of beneficiaries is rejected by the base kernel first.
    checkChoices(trace,label,[[revision,stage]],"reward",first?/Recovery beneficiaries/:/Recovery and equipment rewards/,
      first?new RegExp("rejected after revision "+revision+", actor "+s.actor+", action 0"):/invalid recovery or equipment reward/);
  }
}
export function checkRewardRecord(trace,label,revision,mutate){
  return checkRecord(trace,label,revision,mutate,"reward",/Recovery and equipment rewards/,/invalid recovery or equipment reward/);
}
function checkChoices(trace,label,probes,slot,local,formal){
  let rejected=0;
  for(const [revision,stage] of probes){
    const altered=structuredClone({initial:trace.initial,moves:trace.moves.slice(0,revision+1)});
    const before=altered.moves[revision-1].next;
    const {action,next}=altered.moves[revision];
    assert.equal(before.pilot[slot].stage,stage);
    assert(before.count>1);assert.equal(action.kind,0);
    assert.doesNotThrow(()=>certify(before,next,action));
    const base=action.choice;
    const alternatives=slot==="reserve"||slot==="reward"?before.count-1:1;
    for(let step=1;step<=alternatives;step++){
      action.choice=(base+step)%before.count;
      assert.throws(()=>certify(before,next,action),local);
      const path=".nsh/verify/"+slot+"-"+label+"-"+revision+".ndjson";
      writeFileSync(path,JSON.stringify(altered)+"\n");
      const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["prefix",path],{encoding:"utf8"});
      if(r.error)throw r.error;
      assert.equal(r.status,1,r.stderr);
      assert.match(r.stderr,formal);
      rejected++;
    }
  }
  console.log("Rejected "+rejected+" in-range "+label+" substitutions in TS and Lean.");
}

export function checkGiftRecord(trace,label,revision,mutate,rule=/Gift history or draw recipient/){
  return checkRecord(trace,label,revision,mutate,"gift",rule,/invalid gift history or reward/);
}

export function checkReserveRecord(trace,label,revision,mutate){
  return checkRecord(trace,label,revision,mutate,"reserve",/Reserve choice or history/,/invalid reserve choice or history/);
}

function checkRecord(trace,label,revision,mutate,slot,rule,formal){
  const altered=structuredClone({initial:trace.initial,moves:trace.moves.slice(0,revision+1)});
  const before=altered.moves[revision-1].next;
  const {action,next}=altered.moves[revision];
  assert.doesNotThrow(()=>certify(before,next,action));
  mutate(next.pilot,before.pilot);
  assert.throws(()=>certify(before,next,action),rule);
  const path=".nsh/verify/"+slot+"-"+label+"-"+revision+".ndjson";
  writeFileSync(path,JSON.stringify(altered)+"\n");
  const r=spawnSync("formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":""),["prefix",path],{encoding:"utf8"});
  if(r.error)throw r.error;
  assert.equal(r.status,1,r.stderr);
  assert.match(r.stderr,formal);
}

export function checkGiftBallots(runs,dir,required){
  return checkBallots(runs,dir,required,"gift",s=>inReturn(s)?s.pilot.tag:s.pilot.giftChoice?.stage,
    (s,t,c)=>requestMatches(s,t,c)&&giftActionMatches(s,t,c)&&returnMatches(s,t,c),
    s=>inReturn(s)?/Identity kernel rejected (invalid discard recovery|discard return, physical use or target|return payment|card use charge)$/:
      /Identity kernel rejected (Gift request or exact payment|phase gift and compulsory discard|Gift action, price, recipient or refill)$/);
}
export function checkOfferBallots(runs,dir,required){
  return checkBallots(runs,dir,required,"offer",s=>s.pilot.offer?.stage,
    offerMatches,/Identity kernel rejected Paid selection, response and settlement authority$/);
}
// Distinct starting seats may result in the same remaining queue, and
// several legal targets may have the same downstream life totals.
export function checkCollectionChoices(runs,dir,required){
  return checkBallots(runs,dir,required,"collection",s=>{
    const w=s.pilot.collection;
    return w?.stage!=="pending"?w?.stage:undefined;
  },collectionMatches,/Identity kernel rejected (ordered collection or discount ledger|card use charge)$/);
}
export function checkPhaseChoices(runs,dir,required){
  return checkBallots(runs,dir,required,"phase",s=>s.pilot.phaseAccount?.program?s.pilot.tag:undefined,
    phaseMatches,/Identity kernel rejected (phase costs and damage settlement|card use charge)$/);
}
export function checkClaimChoices(runs,dir,required){
  return checkBallots(runs,dir,required,"claim",s=>s.pilot.claimLedger?.window?.stage,
    claimMatches,/Identity kernel rejected damage claims, suit comparison or redirect$/);
}
export function checkSuitChoices(runs,dir,required){
  return checkBallots(runs,dir,required,"suit",s=>s.pilot.suitWindow.program?s.pilot.tag:null,
    suitMatches,/Identity kernel rejected printed suit payment, lock or reward$/);
}
export function checkJudgmentChoices(runs,dir,required){
  return checkBallots(runs,dir,required,"judgment",s=>s.pilot.judgment.program?s.pilot.tag:null,
    judgmentMatches,/Identity kernel rejected paid judgment, retrial, result, orientation and reward ledger$/);
}
export function checkRefundChoices(runs,dir){
  return checkBallots(runs,dir,["offer"],"refund",s=>s.refund.card?"offer":null,
    (s,t,c)=>refundTransition(s,t,c)!=="invalid",
    /Identity kernel rejected single discard (batch, recipient credit or return|return)$/);
}
export function checkCounterChoices(runs,dir){
  return checkBallots(runs,dir,["choose","pay","extra"],"counter",
    s=>s.counterWindow.menu.length?s.counterWindow.pending[0].stage:null,
    counterMatches,/Identity kernel rejected damage response, guarded follow-up or payment$/);
}
export function checkStockChoices(runs,dir){
  return checkBallots(runs,dir,["pay"],"stock",s=>s.pilot.stockWindow.program?"pay":null,
    stockMatches,/Identity kernel rejected pile search payment, order, random selection and reuse$/);
}
export function checkDelayChoices(runs,dir,required){
  return checkBallots(runs,dir,required,"delay",s=>s.pilot.delayWindow.program?s.pilot.tag:null,
    delayMatches,/Identity kernel rejected (delayed payment, target or virtual attack ledger|move [0-9]+ from 1 to [0-9]+ .*|conversion receipt)$/);
}
function checkBallots(runs,dir,required,family,point,matches,error){
  const windows={},runner="formal/.lake/build/bin/rules"+(process.platform==="win32"?".exe":"");
  let count=0;
  for(const {initial,moves} of runs){
    let before=initial;
    for(const {action,next} of moves){
      const stage=point(before);
      if(stage){
        windows[stage]=(windows[stage]??0)+1;
        certify(before,next,action);
        assert.equal(action.kind,0);
        for(let choice=0;choice<before.count;choice++)if(choice!==action.choice){
          const substitute={...action,choice};
          assert.equal(matches(before,next,substitute),false);
          // Declining the attack can violate the common card-use rule first.
          assert.throws(()=>certify(before,next,substitute),typeof error==="function"?error(before):error);
          count++;
        }
      }
      before=next;
    }
  }
  for(const stage of required)assert(windows[stage]>0,stage);
  assert(count>0);
  const path=dir+"/"+family+"-choices.ndjson";
  writeFileSync(path,runs.map(run=>JSON.stringify(run)+"\n").join(""));
  const result=spawnSync(runner,[family+"s",path],{encoding:"utf8"});
  if(result.error)throw result.error;
  assert.equal(result.status,0,result.stderr);
  assert(result.stdout.includes("Lean rejected "+count+" other "+family+" choices."),result.stdout);
  console.log("Rejected",count,"other legal "+family+" choices in TS and Lean.",windows);
  return {windows,count};
}
