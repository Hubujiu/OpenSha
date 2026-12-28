// SPDX-License-Identifier: GPL-3.0-only
// Pure host-side physical evidence checker. No game commands, UI tokens,
// source JS execution, I/O, or raw identity data in the returned report.
export const PHYSICAL_SOURCE='8bacf20aa4be118c50b573678a53b12bf7e34280';
const PG=['h','s','e','j','x'],GG=['cardPile','discardPile','ordering','special'];
const nat=x=>Number.isSafeInteger(x)&&x>=0;
const own=(v,k)=>Object.hasOwn(v,k);
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>object(x)&&Object.keys(x).length===keys.length&&keys.every(k=>own(x,k));
const check=(ok,code,at)=>{if(!ok){const e=Error(code);e.code=code;e.at=at;throw e;}};
const difference=(a,b)=>[...a].filter(x=>!b.has(x)).length;
const sameSet=(a,b)=>a.size===b.size&&difference(a,b)===0;
const setStatus=(id,status,extra={})=>({id,status,...extra});
const globalHolds=()=>[
 setStatus('physical-card-uniqueness','hold',{missing:'independently approved complete native physical identity/zone capture profile'}),
 setStatus('physical-zone-conservation','hold',{missing:'approved full native state coverage and actual creation/removal/move observation; conditional calculations are not proof of collection completeness'}),
 setStatus('payment-idempotence','hold',{missing:'actual authenticated cost/command identity, exact revision, payment receipt and legality; card movement alone is insufficient'}),
 setStatus('authenticated-legal-command-revision','hold'),
 setStatus('legal-terminal-result','hold'),
 setStatus('formal-equivalence','hold')
];
// No complete source capture profile has yet been audited/approved.
// This function can check exact declared sets/receipts in private memory,
// but it deliberately cannot promote a caller's declaration to global proof.
const listedKey=(seat,kind)=>'seat/'+seat+'/'+kind;
const globalKey=kind=>'global/'+kind;
const seatToken=x=>typeof x==='string'&&/^(0|[1-9][0-9]{0,2})$/.test(x)?x:nat(x)&&x<1000?String(x):null;
function universeId(id,type,at){
 check((typeof id==='string'&&id.length>0&&id.length<=256&&id.trim()===id&&!/[\u0000-\u001f]/.test(id))||nat(id),'invalid-physical-id',at);
 const t=typeof id;
 check(!type.value||type.value===t,'mixed-physical-id-types',at);
 type.value=t;
 // Strings and numbers cannot silently become aliases.
 return t+':'+id;
}
function capture(cp,expectedSeats,expected,types,index){
 check(object(cp)&&Object.keys(cp).every(k=>['ordinal','point','state','universe','unknown'].includes(k))&&nat(cp.ordinal)&&typeof cp.point==='string'&&cp.point.length>0&&cp.point.length<=64&&object(cp.state),'invalid-checkpoint',index);
 check(cp.universe==null||exact(cp.universe,['basis','ids']),'invalid-universe-shape',index);
 check(cp.unknown===undefined||Array.isArray(cp.unknown)&&cp.unknown.every(x=>typeof x==='string'&&x.length>0),'invalid-unknown-coverage-shape',index);
 const s=cp.state;
 check(Array.isArray(s.players)&&object(s.zones),'invalid-oracle-state',index);
 const map=new Map(),zones=new Set(),seats=new Set(),unknown=new Set(cp.unknown??[]);
 function ingest(key,cards){
  check(!zones.has(key)&&Array.isArray(cards),'invalid-or-duplicate-zone',index);
  zones.add(key);
  for(const card of cards){
   check(object(card)&&own(card,'id')&&card.virtual!==true,'missing-or-unsupported-physical-card',index);
   const id=universeId(card.id,types,index);
   check(!map.has(id),'duplicate-observed-physical-id',index);
   map.set(id,key);
  }
 }
 for(const p of s.players){
  check(object(p),'invalid-player',index);
  const seat=seatToken(p.seat);
  check(seat!==null&&!seats.has(seat)&&object(p.zones),'invalid-or-duplicate-seat',index);
  seats.add(seat);
  if(!expectedSeats.has(seat))unknown.add('unexpected-seat');
  for(const k of Object.keys(p.zones)){
   if(!PG.includes(k)){unknown.add('unexpected-player-zone');continue;}
   ingest(listedKey(seat,k),p.zones[k]);
  }
 }
 for(const k of Object.keys(s.zones)){
  if(!GG.includes(k)){unknown.add('unexpected-global-zone');continue;}
  ingest(globalKey(k),s.zones[k]);
 }
 const missing=[...expected].filter(x=>!zones.has(x));
 const observed=new Set(map.keys());
 let candidateUniverse=null,basis='unavailable',conditional=false;
 if(cp.universe!=null){
  const u=cp.universe;basis=u.basis;
  check(['native-creation-ledger','native-dom-scan','observed-zone-union'].includes(basis)&&Array.isArray(u.ids),'invalid-universe-basis',index);
  candidateUniverse=new Set();
  for(const raw of u.ids){const id=universeId(raw,types,index);check(!candidateUniverse.has(id),'duplicate-declared-universe-id',index);candidateUniverse.add(id);}
  // Only the independent-generation-ledger claim is capable of a conditional
  // universe equality check. Observed-union/DOM enumeration is not independent.
  if(basis==='native-creation-ledger'){
   check(difference(observed,candidateUniverse)===0,'observed-id-absent-from-declared-ledger',index);
   if(!missing.length&&!unknown.size){
    check(sameSet(observed,candidateUniverse),'declared-ledger-zone-mismatch',index);
    conditional=true;
   }
  }
 }
 return {map,zones,observed,candidateUniverse,conditional,
  report:{ordinal:cp.ordinal,observedCards:map.size,observedZones:zones.size,expectedZones:expected.size,missingZones:missing.length,unknownCoverage:unknown.size,
   observedPhysicalIdentity:setStatus('observed-physical-ids','observed-pass'),
   independentUniverseBasis:basis,declaredUniverseCount:candidateUniverse?.size??null,
   universeConsistency:conditional?'conditional-pass':'hold',coverageApproved:false}};
}
function readReceipts(interval,expected,types,index){
 check(exact(interval,['fromOrdinal','toOrdinal','coverage','receipts'])&&nat(interval.fromOrdinal)&&nat(interval.toOrdinal)&&interval.fromOrdinal<interval.toOrdinal&&['partial','complete-declared-observation'].includes(interval.coverage)&&Array.isArray(interval.receipts),'invalid-interval',index);
 const rows=[];
 for(const [i,r] of interval.receipts.entries()){
  const at={interval:index,receipt:i+1};
  check(exact(r,['ordinal','event','op','id','from','to'])&&r.ordinal===i+1&&(typeof r.event==='string'&&r.event.length>0&&r.event.length<=128||nat(r.event))&&['move','create','retire'].includes(r.op),'invalid-or-duplicate-receipt',at);
  const id=universeId(r.id,types,at);
  const from=r.from,to=r.to;
  check((from===null||typeof from==='string'&&from.length>0)&&(to===null||typeof to==='string'&&to.length>0),'invalid-receipt-zone',at);
  check(r.op==='move'?from!==null&&to!==null&&from!==to:r.op==='create'?from===null&&to!==null:from!==null&&to===null,'invalid-receipt-operation-shape',at);
  rows.push({ordinal:r.ordinal,op:r.op,id,from,to,knownZones:(from===null||expected.has(from))&&(to===null||expected.has(to))});
 }
 return rows;
}
function transition(a,b,interval,expected,types,retired,everSeen,index){
 const missingBefore=difference(a.observed,b.observed),addedAfter=difference(b.observed,a.observed);
 const changedLocation=[...a.map.entries()].filter(([id,z])=>b.map.has(id)&&b.map.get(id)!==z).length;
 const report={beforeOrdinal:a.report.ordinal,afterOrdinal:b.report.ordinal,observedCardsBefore:a.observed.size,observedCardsAfter:b.observed.size,
  observedIdentitySetEqual:missingBefore===0&&addedAfter===0,observedMissingAtAfter:missingBefore,observedAddedAtAfter:addedAfter,observedChangedLocations:changedLocation,
  declaredUniverseSetEqual:a.candidateUniverse&&b.candidateUniverse?sameSet(a.candidateUniverse,b.candidateUniverse):null,
  movementReceiptCount:0,moveReplay:'hold',coverageApproved:false};
 if(!interval)return report;
 const rows=readReceipts(interval,expected,types,index);report.movementReceiptCount=rows.length;
 if(interval.coverage!=='complete-declared-observation'||!a.conditional||!b.conditional||rows.some(r=>!r.knownZones))return report;
 const m=new Map(a.map);
 for(const r of rows){
  const at={interval:index,receipt:r.ordinal};
  if(r.op==='move'){
   check(m.has(r.id)&&m.get(r.id)===r.from,'receipt-wrong-current-zone',at);
   m.set(r.id,r.to);
  }else if(r.op==='create'){
   // Birth is a real creation witness, not disappearance/reappearance in a
   // sampled DOM. Reuse needs a new stable physical object identity.
   check(!m.has(r.id)&&!retired.has(r.id)&&!everSeen.has(r.id),'receipt-duplicate-physical-creation',at);
   m.set(r.id,r.to);everSeen.add(r.id);
  }else{
   check(m.has(r.id)&&m.get(r.id)===r.from,'receipt-invalid-physical-retirement',at);
   m.delete(r.id);retired.add(r.id);
  }
 }
 check(m.size===b.map.size&&[...m.entries()].every(([id,z])=>b.map.get(id)===z),'receipt-replayed-zones-differ',index);
 report.moveReplay='conditional-pass';return report;
}
/** Input contains private host snapshots from ONE actual match. Never
 * log/cache/return snapshots or ids. The returned report is aggregate-only.
 * expectedSeats is trusted match setup, not inferred from current players.
 * ordinal is capture ordering, not a native legal game revision.
 */
export function checkOraclePhysicalRun(input){
 const checkpoints=[],transitions=[],checks=globalHolds();
 try{
  check(object(input)&&Object.keys(input).every(k=>['source','match','expectedSeats','checkpoints','intervals'].includes(k))&&input.source===PHYSICAL_SOURCE&&typeof input.match==='string'&&input.match.length>0&&input.match.length<=128&&Array.isArray(input.expectedSeats)&&input.expectedSeats.length>=2&&input.expectedSeats.length<=16&&Array.isArray(input.checkpoints)&&input.checkpoints.length>0&&input.checkpoints.length<=10000,'invalid-run');
  const seats=input.expectedSeats.map(seatToken);
  check(seats.every(x=>x!==null)&&new Set(seats).size===seats.length,'invalid-expected-seats');
  const expected=new Set([...seats.flatMap(s=>PG.map(k=>listedKey(s,k))),...GG.map(globalKey)]);
  const types={value:null},captures=[],ordinals=new Set();
  for(const [i,cp] of input.checkpoints.entries()){
   check(object(cp)&&nat(cp.ordinal)&&!ordinals.has(cp.ordinal)&&(i===0||input.checkpoints[i-1].ordinal<cp.ordinal),'nonmonotone-or-duplicate-checkpoint',i+1);
   ordinals.add(cp.ordinal);const c=capture(cp,new Set(seats),expected,types,i+1);captures.push(c);checkpoints.push(c.report);
  }
  const intervals=input.intervals??[];
  check(Array.isArray(intervals)&&intervals.length<=Math.max(0,captures.length-1),'invalid-interval-list');
  const byPair=new Map();
  for(const [i,row] of intervals.entries()){
   check(object(row)&&nat(row.fromOrdinal)&&nat(row.toOrdinal),'invalid-interval-reference',i+1);
   const f=captures.findIndex(c=>c.report.ordinal===row.fromOrdinal);
   check(f>=0&&captures[f+1]?.report.ordinal===row.toOrdinal&&!byPair.has(row.fromOrdinal),'nonadjacent-or-duplicate-interval',i+1);
   byPair.set(row.fromOrdinal,row);
  }
  const retired=new Set(),everSeen=new Set(captures[0].observed);
  for(let i=0;i+1<captures.length;i++){
   const a=captures[i],b=captures[i+1];
   if(a.candidateUniverse)for(const id of a.candidateUniverse)everSeen.add(id);
   transitions.push(transition(a,b,byPair.get(a.report.ordinal),expected,types,retired,everSeen,i+1));
   for(const id of b.observed)everSeen.add(id); // never infer creation from a new observed location
  }
  return {schema:'opensha/noname-physical-gate-report/1',verdict:'hold',productionEligible:false,checkpoints,transitions,checks};
 }catch(e){
  return {schema:'opensha/noname-physical-gate-report/1',verdict:'reject',productionEligible:false,checkpoints,transitions,checks,
   violation:{code:e.code??'invalid-observation',...(e.at!==undefined?{at:e.at}:{})}};
 }
}

// Pinned historical count-only summaries can be classified without pretending
// that their hashes/counts reconstruct any private physical ID list.
export function checkCountOnlyAppSummary(summary){
 const checks=globalHolds();
 try{
  check(object(summary)&&summary.schema==='opensha/noname-full-app-observation/1'&&summary.source?.commit===PHYSICAL_SOURCE,'unsupported-app-summary');
  check(summary.admission?.physicalConservationProven===false,'unbacked-count-conservation-claim');
  const runs=[];
  for(const [i,run] of [summary.first,summary.second].entries()){
   check(object(run?.checkpointStates),'missing-summary-checkpoints',i+1);
   const rows=[];
   for(const name of ['initial','mulligan','auto','terminal']){
    const s=run.checkpointStates[name];
    check(object(s)&&Array.isArray(s.players)&&object(s.zoneCounts)&&nat(s.missingPhysicalIds),'invalid-summary-checkpoint',i+1);
    const counts=[...Object.values(s.zoneCounts),...s.players.flatMap(p=>Object.values(p.zoneCounts??{}))];
    check(counts.length>0&&counts.every(nat),'invalid-summary-counts',i+1);
    rows.push({point:name,reportedCardCount:counts.reduce((n,x)=>n+x,0),reportedMissingPhysicalIdCount:s.missingPhysicalIds});
   }
   runs.push({run:i+1,checkpoints:rows});
  }
  return {schema:'opensha/noname-physical-gate-report/1',verdict:'hold',productionEligible:false,runs,
    observedIdentityLists:'unavailable',checks};
 }catch(e){
  return {schema:'opensha/noname-physical-gate-report/1',verdict:'reject',productionEligible:false,checks,violation:{code:e.code??'invalid-summary'}};
 }
}
