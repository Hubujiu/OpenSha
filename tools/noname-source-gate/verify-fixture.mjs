// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {verifyObservedTrace,verifyPinnedArtifact,readPinnedFixture,gitBlob,OBSERVER_BLOB,OBSERVER_RECEIPT} from './gate.mjs';
const bytes=readFileSync(process.argv[2]??'');
const {validateTrace:originalObserverValidate}=await import(pathToFileURL(resolve(process.argv[3]??'')));
assert.equal(gitBlob(bytes),OBSERVER_BLOB);
const rows=readPinnedFixture(bytes),reports=verifyPinnedArtifact(bytes);
const held=['authenticated-legal-command-revision','physical-card-uniqueness','physical-zone-conservation','payment-idempotence','legal-terminal-result','formal-equivalence'];
const sum=(key,field)=>reports.reduce((n,r)=>n+r.checks.find(x=>x.id===key).evidence[field],0);
for(const [i,r] of reports.entries()){
 assert.equal(originalObserverValidate(rows[i]),true);
 assert.equal(r.verdict,'hold');assert.equal(r.productionEligible,false);
 for(const h of held)assert.equal(r.checks.find(x=>x.id===h).status,'hold');
 for(const h of ['pinned-observer-artifact','schema','observed-event-identity','observed-owner-menu-cost-decisions','oracle-nested-stack','oracle-real-choice-and-cost-order'])assert.equal(r.checks.find(x=>x.id===h).status,'observed-pass');
}
assert.equal(sum('observed-event-identity','events'),51);
assert.equal(sum('observed-event-identity','transitions'),99);
assert.equal(sum('observed-owner-menu-cost-decisions','actions'),19);
assert.equal(sum('oracle-nested-stack','entries'),51);
assert.equal(sum('oracle-nested-stack','returns'),48);
assert.equal(sum('oracle-real-choice-and-cost-order','choicesConsumed'),3);
assert.equal(sum('oracle-real-choice-and-cost-order','costsOrdered'),4);
assert.equal(sum('oracle-real-choice-and-cost-order','declinesChecked'),1);
const generic=verifyObservedTrace(rows[0],{artifactBound:true,provenance:true});
assert.equal(generic.verdict,'hold');
assert.equal(generic.checks.find(x=>x.id==='pinned-observer-artifact').status,'hold');
assert.equal(generic.checks.find(x=>x.id==='oracle-nested-stack').status,'hold');
const mutations=[
 ['source-version',0,t=>t.source='0'.repeat(40)],
 ['unknown-schema-complete-state-claim',0,t=>t.physicalState={complete:true}],
 ['event-id-duplicate',0,t=>t.events[2].event=2],
 ['event-parent-self',0,t=>t.events[2].parent=3],
 ['foreign-event-actor',0,t=>t.events[2].actor=9],
 ['missing-action',0,t=>t.actions.pop()],
 ['duplicate-action',0,t=>t.actions.push(t.actions[0])],
 ['wrong-content-owner',0,t=>t.events[t.actions[0].content-1].actor=0],
 ['wrong-choice-owner',0,t=>t.choices[0].actor=1],
 ['choice-out-of-range',0,t=>t.choices[0].index=99],
 ['duplicate-cost',0,t=>t.costs.push(t.costs[0])],
 ['false-cost-with-content',0,t=>t.costs[0].accepted=false],
 ['cancelled-status-hidden',1,t=>{const a=t.actions.find(a=>a.status==='cancelled');a.status='no-content';}],
 ['unobserved-event',0,t=>{const id=t.events.at(-1).event;t.transitions=t.transitions.filter(r=>r.active!==id&&r.previous!==id).map((r,i)=>({...r,order:i+1}));}],
 ['known-but-discontinuous-previous',0,t=>t.transitions[5].previous=2],
 ['wrong-return-to-existing-sibling',0,t=>t.transitions[4].active=2],
 ['first-entry-with-wrong-parent',0,t=>t.events[3].parent=2],
 ['child-reentry',0,t=>{t.transitions[6].active=3;}],
 ['truncated-final-return',0,t=>t.transitions.pop()],
 ['unfinished-fixture-root',0,t=>t.events[0].finished=false],
 ['choice-selected-other-valid-control',0,t=>{t.choices[0].index=0;t.choices[0].selected=t.choices[0].options[0];}],
 ['cost-occurs-after-content',0,t=>{
   const c=t.costs[0],a=t.actions.find(a=>a.event===t.events[c.event-1].parent);
   const beforeCost=c.event,beforeContent=a.content;
   // Distinct sibling payloads exchanged, IDs/owners/parent still valid.
   const ce=t.events[beforeCost-1],xe=t.events[beforeContent-1];
   [ce.name,xe.name]=[xe.name,ce.name];c.event=beforeContent;a.content=beforeCost;
 }],
];
const rejected=[],additional=[];
for(const [id,index,mutate] of mutations){
 const t=structuredClone(rows[index]);mutate(t);
 const r=verifyObservedTrace(t,{profile:'oracle-nested-v1'});
 assert.equal(r.verdict,'reject',id);
 const bad=r.checks.find(x=>x.status==='reject');
 let observerAccepted=false;
 try{observerAccepted=originalObserverValidate(t)===true;}catch{}
 if(observerAccepted)additional.push(id);
 rejected.push({id,check:bad.id,code:bad.code,originalObserverAccepted:observerAccepted});
}
for(const id of ['known-but-discontinuous-previous','wrong-return-to-existing-sibling','truncated-final-return','unfinished-fixture-root','choice-selected-other-valid-control','cost-occurs-after-content'])assert(additional.includes(id),id);
const extra=Buffer.concat([bytes,Buffer.from(' ')]);
assert.throws(()=>verifyPinnedArtifact(extra),/pinned-artifact-bytes-differ/);
rejected.push({id:'artifact-byte-tamper',check:'pinned-observer-artifact',code:'pinned-artifact-bytes-differ'});
const receipt={schema:'opensha/source-invariant-gate-receipt/0',sourceReceipt:OBSERVER_RECEIPT,artifactBlob:OBSERVER_BLOB,
 profiles:rows.map((t,i)=>({match:t.match,report:reports[i]})),rejected,additionalObservedTemporalRejects:additional,globalHolds:held,overall:'hold',productionEligible:false};
if(process.env.GATE_RECEIPT)writeFileSync(process.env.GATE_RECEIPT,JSON.stringify(receipt,null,2)+'\n');
console.log(JSON.stringify({actualSourceFixtures:rows.length,events:51,switches:99,sourceActions:19,choicesConsumed:3,acceptedCostDecisionsBeforeContent:4,declinedCostWithoutContent:1,mutationsRejected:rejected.length,additional,globalHolds:held.length,verdict:'hold'}));
