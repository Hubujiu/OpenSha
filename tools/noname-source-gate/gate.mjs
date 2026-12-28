// SPDX-License-Identifier: GPL-3.0-only
// External read-only checker of a limited source observation, not an engine.
import {createHash} from 'node:crypto';
export const SOURCE='8bacf20aa4be118c50b573678a53b12bf7e34280';
export const OBSERVER_RECEIPT='8272735736f6f08fe74e50199e411ea62a64b60a';
export const OBSERVER_BLOB='b3ab8cb3a0e383d482f2fb50dad3874f6045e2bf';
const own=(v,k)=>Object.hasOwn(v,k);
const exact=(v,ks)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===ks.length&&ks.every(k=>own(v,k));
const nat=x=>Number.isSafeInteger(x)&&x>=0;
const atom=x=>typeof x==='string'&&/^[A-Za-z0-9_.:-]{1,100}$/.test(x);
const fail=(code,at)=>{const e=Error(code);e.code=code;e.at=at;throw e;};
const check=(yes,code,at)=>{if(!yes)fail(code,at);};
const gate=(id,fn)=>{try{return {id,status:'observed-pass',evidence:fn()};}catch(e){return {id,status:'reject',code:e.code??'invalid-record',...(nat(e.at)?{at:e.at}:{})};}};
const hold=(id,missing)=>({id,status:'hold',missing});
const result=checks=>({verdict:checks.some(x=>x.status==='reject')?'reject':'hold',productionEligible:false,checks});
// Git object digest binds prior known bytes, not new trace authenticity.
export function gitBlob(bytes){
 const b=Buffer.from(bytes);
 return createHash('sha1').update('blob '+b.byteLength+'\0').update(b).digest('hex');
}
export function readPinnedFixture(bytes){
 check(gitBlob(bytes)===OBSERVER_BLOB,'pinned-artifact-bytes-differ');
 const rows=JSON.parse(Buffer.from(bytes).toString('utf8'));
 check(Array.isArray(rows)&&rows.length===3,'pinned-artifact-profile');
 return rows;
}
function input(t){
 check(exact(t,['schema','source','match','seats','events','transitions','actions','choices','costs']),'schema-fields');
 check(t.schema==='opensha/noname-observed-trace/1'&&t.source===SOURCE&&atom(t.match)&&nat(t.seats)&&t.seats>=2&&t.seats<=16,'schema-scope');
 check(['events','transitions','actions','choices','costs'].every(k=>Array.isArray(t[k])),'schema-list');
 check(t.events.length>0&&t.events.length<=10000&&t.transitions.length>0&&t.transitions.length<=30000&&['actions','choices','costs'].every(k=>t[k].length<=t.events.length),'schema-size');
 return {events:t.events.length,transitions:t.transitions.length};
}
function identities(t){
 const {events,transitions,seats}=t,id=x=>nat(x)&&x>=1&&x<=events.length,seat=x=>x===null||nat(x)&&x<seats;
 for(const [i,e] of events.entries()){
  check(exact(e,['event','parent','actor','sourceActor','name','finished','nativeCancelled']),'event-fields',i+1);
  check(e.event===i+1&&(e.parent===null||id(e.parent)&&e.parent<e.event)&&seat(e.actor)&&seat(e.sourceActor)&&atom(e.name)&&typeof e.finished==='boolean'&&typeof e.nativeCancelled==='boolean'&&(!e.nativeCancelled||e.name==='trigger'),'event-identity',i+1);
 }
 const seen=new Set();
 for(const [i,r] of transitions.entries()){
  check(exact(r,['order','active','previous'])&&r.order===i+1&&(r.active===null||id(r.active))&&(r.previous===null||id(r.previous)),'transition-identity',i+1);
  if(r.active!==null)seen.add(r.active);
  if(r.previous!==null)seen.add(r.previous);
 }
 check(events.every(e=>seen.has(e.event)),'event-not-observed');
 return {events:events.length,transitions:transitions.length};
}
function records(t){
 const ev=id=>nat(id)&&id>0&&id<=t.events.length?t.events[id-1]:undefined;
 const owner=(r,name)=>{
  const e=ev(r.event);
  check(e&&nat(r.actor)&&r.actor<t.seats&&e.actor===r.actor&&e.name===name&&e.finished,'observed-owner',r.event);
  return e;
 };
 const uniqueList=(list,expected,label)=>{
  const actual=list.map(r=>r.event).sort((a,b)=>a-b);
  check(new Set(actual).size===actual.length&&actual.length===expected.length&&actual.every((id,i)=>id===expected[i]),label);
 };
 uniqueList(t.actions,t.events.filter(e=>e.name==='trigger').map(e=>e.event),'action-coverage');
 uniqueList(t.choices,t.events.filter(e=>e.name==='chooseControl').map(e=>e.event),'choice-coverage');
 uniqueList(t.costs,t.events.filter(e=>e.name.endsWith('_cost')&&ev(e.parent)?.name==='trigger').map(e=>e.event),'cost-coverage');
 for(const a of t.actions){
  check(exact(a,['event','actor','skill','status','content']),'action-fields',a.event);
  const e=owner(a,'trigger');
  check(atom(a.skill)&&['cancelled','no-content','content-finished'].includes(a.status)&&(a.status==='cancelled')===e.nativeCancelled,'action-status',a.event);
  const children=t.events.filter(c=>c.parent===a.event&&c.name===a.skill);
  if(a.status==='content-finished')check(children.length===1&&children[0].event===a.content&&children[0].actor===a.actor&&children[0].finished,'content-owner-parent',a.event);
  else check(a.content===null&&children.length===0,'cancelled-or-empty-has-content',a.event);
 }
 for(const q of t.choices){
  check(exact(q,['event','actor','options','index','selected']),'choice-fields',q.event);owner(q,'chooseControl');
  check(Array.isArray(q.options)&&q.options.length>0&&q.options.length<=256&&q.options.every(atom)&&nat(q.index)&&q.index<q.options.length&&q.options[q.index]===q.selected,'choice-result-not-in-menu',q.event);
 }
 for(const c of t.costs){
  check(exact(c,['event','actor','accepted'])&&typeof c.accepted==='boolean'&&ev(c.event)?.name.endsWith('_cost'),'cost-fields',c.event);
  const e=owner(c,ev(c.event).name),parent=ev(e.parent),a=t.actions.find(a=>a.event===e.parent);
  check(parent?.name==='trigger'&&parent.actor===c.actor&&a,'cost-owner-parent',c.event);
  check(c.accepted||a.status!=='content-finished','rejected-cost-content',c.event);
 }
 return {actions:t.actions.length,choices:t.choices.length,costs:t.costs.length,costDecisionsAccepted:t.costs.filter(c=>c.accepted).length,costDecisionsDeclined:t.costs.filter(c=>!c.accepted).length};
}
// Strict single-root direct nested topology only for the actual source oracle.
function stackWalk(t){
 const root=t.events[0];check(root.name==='oracleRoot'&&root.parent===null&&t.events.filter(e=>e.parent===null).length===1,'oracle-root');
 check(t.events.every(e=>e.finished),'fixture-incomplete-event-snapshot');
 const seen=new Set(),stack=[],entry=new Map(),exit=new Map();
 for(const r of t.transitions){
  const prior=stack.at(-1)??null;
  check(r.previous===prior&&r.active!==null,'discontinuous-active-event',r.order);
  if(!seen.has(r.active)){
   check(r.active===seen.size+1&&t.events[r.active-1].parent===prior,'out-of-order-child-entry',r.order);
   seen.add(r.active);stack.push(r.active);entry.set(r.active,r.order);
  }else{
   check(stack.length>1&&stack.at(-2)===r.active&&t.events[prior-1]?.parent===r.active,'invalid-return-or-event-reentry',r.order);
   exit.set(stack.pop(),r.order);
  }
 }
 check(stack.length===1&&stack[0]===1&&seen.size===t.events.length&&exit.size===t.events.length-1,'incomplete-nested-observation');
 return {entry,exit,counts:{entries:entry.size,returns:exit.size,transitions:t.transitions.length}};
}
function consumption(t,walk){
 let choicesConsumed=0,costsOrdered=0,declinesChecked=0;
 for(const q of t.choices){
  const e=t.events[q.event-1],parent=t.events[e.parent-1];
  check(parent?.name==='arrangeTrigger','not-an-oracle-scheduler-choice',q.event);
  const qExit=walk.exit.get(q.event);
  const siblings=t.actions.filter(a=>t.events[a.event-1].parent===e.parent&&walk.entry.get(a.event)>qExit).sort((a,b)=>walk.entry.get(a.event)-walk.entry.get(b.event));
  const next=siblings[0];
  check(next&&next.actor===q.actor&&next.skill===q.selected,'selected-control-not-next-observed-trigger',q.event);
  choicesConsumed++;
 }
 for(const c of t.costs){
  const e=t.events[c.event-1],a=t.actions.find(a=>a.event===e.parent);
  check(a&&e.name===a.skill+'_cost'&&walk.entry.get(a.event)<walk.entry.get(c.event)&&walk.exit.get(c.event)<walk.exit.get(a.event),'cost-not-inside-observed-trigger',c.event);
  if(!c.accepted){check(a.status==='cancelled'&&a.content===null,'decline-not-cancelled',c.event);declinesChecked++;continue;}
  check(a.status==='content-finished'&&walk.exit.get(c.event)<walk.entry.get(a.content),'cost-not-before-content',c.event);
  costsOrdered++;
 }
 return {choicesConsumed,costsOrdered,declinesChecked};
}
const PINNED_ARTIFACT=Symbol('verified exact observer bytes');
const globalHolds=()=>[
 hold('authenticated-legal-command-revision',['authenticated actor','actual action identity','legal menu at native revision','engine authorization/commit result']),
 hold('physical-card-uniqueness',['complete source physical identity universe','all zones including private/ordering/storage/excluded','virtual-vs-physical card distinction']),
 hold('physical-zone-conservation',['before/after complete native snapshots','actual physical creation/removal and transfer receipts']),
 hold('payment-idempotence',['actual confirmed physical cost identity','physical transfer receipt','native command/revision and before/after ownership']),
 hold('legal-terminal-result',['actual game-over event','complete mode/roles/life state','victory rule evidence']),
 hold('formal-equivalence',['complete source projection','mode semantics','validated equivalence theorem or checked trace']),
];
export function verifyObservedTrace(t,{profile='observation-only',provenance}={}){
 const checks=[];
 checks.push(provenance===PINNED_ARTIFACT?{id:'pinned-observer-artifact',status:'observed-pass',evidence:{receipt:OBSERVER_RECEIPT,scope:'actual source fixture bytes; no rule proof'}}:hold('pinned-observer-artifact',['external trusted capture receipt']));
 const header=gate('schema',()=>input(t));checks.push(header);
 if(header.status==='reject')return result([...checks,...globalHolds()]);
 const ids=gate('observed-event-identity',()=>identities(t));checks.push(ids);
 if(ids.status==='reject')return result([...checks,...globalHolds()]);
 const basic=gate('observed-owner-menu-cost-decisions',()=>records(t));checks.push(basic);
 if(basic.status==='reject')return result([...checks,...globalHolds()]);
 if(profile==='oracle-nested-v1'){
  let walk;
  const stack=gate('oracle-nested-stack',()=>{walk=stackWalk(t);return walk.counts;});checks.push(stack);
  if(stack.status!=='reject')checks.push(gate('oracle-real-choice-and-cost-order',()=>consumption(t,walk)));
 }else{
  checks.push(hold('oracle-nested-stack',['exact source event topology/profile']));
  checks.push(hold('oracle-real-choice-and-cost-order',['source semantics of each control/cost and actual event topology']));
 }
 return result([...checks,...globalHolds()]);
}
export function verifyPinnedArtifact(bytes){
 const rows=readPinnedFixture(bytes);
 return rows.map(t=>verifyObservedTrace(t,{profile:'oracle-nested-v1',provenance:PINNED_ARTIFACT}));
}
