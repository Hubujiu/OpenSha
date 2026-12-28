// SPDX-License-Identifier: GPL-3.0-only
// These controls are synthetic. They do not establish a source gameplay claim.
export function runSyntheticControls(check,source){
 const clone=x=>JSON.parse(JSON.stringify(x));
 const card=id=>({id,name:'same-printed-face',suit:'heart',number:9});
 const cards=xs=>xs.map(card);
 const state=({deck=['a','b'],h0=['c'],h1=[],discard=[],ordering=[],special=[]}={})=>({
  players:[{seat:'0',zones:{h:cards(h0),s:[],e:[],j:[],x:[]}},{seat:'1',zones:{h:cards(h1),s:[],e:[],j:[],x:[]}}],
  zones:{cardPile:cards(deck),discardPile:cards(discard),ordering:cards(ordering),special:cards(special)}
 });
 const universe=ids=>({basis:'native-creation-ledger',ids});
 const cp=(ordinal,s,u=null,unknown=[])=>({ordinal,point:'synthetic-'+ordinal,state:s,universe:u,unknown});
 const run=(checkpoints,intervals=[])=>({source,match:'synthetic-only',expectedSeats:['0','1'],checkpoints,intervals});
 const iv=(receipts,coverage='complete-declared-observation')=>({fromOrdinal:0,toOrdinal:1,coverage,receipts});
 const move=(ordinal,id,from,to)=>({ordinal,event:'synthetic-event',op:'move',id,from,to});
 const birth=(ordinal,id,to)=>({ordinal,event:'synthetic-create',op:'create',id,from:null,to});
 const retire=(ordinal,id,from)=>({ordinal,event:'synthetic-retire',op:'retire',id,from,to:null});
 const one=()=>run([cp(0,state())]);
 const a=cp(0,state(),universe(['a','b','c']));
 const b=cp(1,state({deck:['b'],h0:['c','a']}),universe(['a','b','c']));
 const moveRun=()=>run([clone(a),clone(b)],[iv([move(1,'a','global/cardPile','seat/0/h')])]);
 const cases=[];
 const verify=(name,input,expected,predicate=()=>true)=>{
  const r=check(input);
  if(r.verdict!==expected||!predicate(r)||r.productionEligible!==false)throw Error('control failed: '+name+' got '+JSON.stringify(r));
  if(r.checks.some(c=>c.status!=='hold'))throw Error('global check promoted: '+name);
  cases.push({name,verdict:r.verdict,...(r.violation?{violation:r.violation.code}:{})});
 };
 verify('observed-lists-unique-no-independent-universe',one(),'hold',r=>r.checkpoints[0].observedPhysicalIdentity.status==='observed-pass'&&r.checkpoints[0].universeConsistency==='hold');
 verify('same-count-different-observed-ids',run([cp(0,state()),cp(1,state({deck:['a','d']}))]),'hold',r=>r.transitions[0].observedCardsBefore===r.transitions[0].observedCardsAfter&&!r.transitions[0].observedIdentitySetEqual);
 verify('same-id-set-without-transfer-evidence',run([cp(0,state()),cp(1,state({deck:['b'],h0:['c','a']}))]),'hold',r=>r.transitions[0].observedIdentitySetEqual&&r.transitions[0].observedChangedLocations===1&&r.transitions[0].moveReplay==='hold');
 verify('same-printed-card-distinct-physical-ids',run([clone(a)]),'hold',r=>r.checkpoints[0].universeConsistency==='conditional-pass');
 verify('observed-zone-union-not-independent',run([cp(0,state(),{basis:'observed-zone-union',ids:['a','b','c']})]),'hold',r=>r.checkpoints[0].universeConsistency==='hold');
 verify('declared-complete-physical-move-replay',moveRun(),'hold',r=>r.transitions[0].moveReplay==='conditional-pass');
 const created=cp(1,state({deck:['b'],h0:['c','a'],special:['d']}),universe(['a','b','c','d']));
 verify('declared-creation-and-movement',run([clone(a),created],[iv([move(1,'a','global/cardPile','seat/0/h'),birth(2,'d','global/special')])]),'hold',r=>r.transitions[0].moveReplay==='conditional-pass'&&!r.transitions[0].declaredUniverseSetEqual);
 const removed=cp(1,state({deck:['b'],h0:['c']}),universe(['b','c']));
 verify('declared-actual-retirement-not-zone-disappearance',run([clone(a),removed],[iv([retire(1,'a','global/cardPile')])]),'hold',r=>r.transitions[0].moveReplay==='conditional-pass');
 verify('partial-receipt-is-not-full-replay',run([clone(a),clone(b)],[iv([move(1,'a','seat/0/h','global/discardPile')],'partial')]),'hold',r=>r.transitions[0].moveReplay==='hold');
 const mutant=(name,fn,expect='reject',predicate=()=>true,base=one)=>{
  const r=base();fn(r);verify(name,r,expect,predicate);
 };
 mutant('duplicate-id-in-one-zone',x=>x.checkpoints[0].state.zones.cardPile.push(card('a')));
 mutant('duplicate-id-across-player-and-pile',x=>x.checkpoints[0].state.players[0].zones.h.push(card('a')));
 mutant('null-id',x=>x.checkpoints[0].state.zones.cardPile[0].id=null);
 mutant('mixed-native-id-type',x=>x.checkpoints[0].state.zones.cardPile[0].id=1);
 mutant('virtual-card-as-physical',x=>x.checkpoints[0].state.zones.cardPile[0].virtual=true);
 mutant('missing-player-zone',x=>delete x.checkpoints[0].state.players[0].zones.x,'hold',r=>r.checkpoints[0].missingZones===1);
 mutant('missing-global-pile',x=>delete x.checkpoints[0].state.zones.special,'hold',r=>r.checkpoints[0].missingZones===1);
 mutant('missing-dead-seat-coverage',x=>x.checkpoints[0].state.players.pop(),'hold',r=>r.checkpoints[0].missingZones===5);
 mutant('unknown-unmapped-zone',x=>x.checkpoints[0].state.zones.someOtherPhysicalStorage=[],'hold',r=>r.checkpoints[0].unknownCoverage===1);
 mutant('explicit-unknown-coverage',x=>x.checkpoints[0].unknown.push('removed-zone-not-read'),'hold',r=>r.checkpoints[0].unknownCoverage===1);
 mutant('caller-complete-assertion',x=>x.complete=true);
 mutant('unknown-checkpoint-complete-assertion',x=>x.checkpoints[0].complete=true);
 mutant('duplicate-player-seat',x=>x.checkpoints[0].state.players.push(x.checkpoints[0].state.players[0]));
 mutant('duplicate-declared-universe-id',x=>x.checkpoints[0].universe=universe(['a','a','b','c']));
 mutant('declared-independent-universe-missing-observed-id',x=>x.checkpoints[0].universe=universe(['a','b']));
 mutant('declared-independent-universe-extra-id-with-all-zones',x=>x.checkpoints[0].universe=universe(['a','b','c','d']));
 mutant('unknown-native-universe-basis',x=>x.checkpoints[0].universe={basis:'caller-assertion',ids:['a','b','c']});
 mutant('duplicate-observation-ordinal',x=>x.checkpoints.push(x.checkpoints[0]));
 mutant('duplicate-interval',x=>x.intervals.push(x.intervals[0]),'reject',()=>true,moveRun);
 mutant('nonadjacent-interval',x=>x.intervals[0].toOrdinal=2,'reject',()=>true,moveRun);
 mutant('receipt-wrong-custody',x=>x.intervals[0].receipts[0].from='global/discardPile','reject',()=>true,moveRun);
 mutant('receipt-unowned-physical-id',x=>x.intervals[0].receipts[0].id='not-in-before-state','reject',()=>true,moveRun);
 mutant('receipt-duplicate-sequence',x=>x.intervals[0].receipts.push(x.intervals[0].receipts[0]),'reject',()=>true,moveRun);
 mutant('receipt-create-existing-id',x=>x.intervals[0].receipts=[birth(1,'a','seat/0/h')],'reject',()=>true,moveRun);
 mutant('receipt-retire-missing-id',x=>x.intervals[0].receipts=[retire(1,'d','global/cardPile')],'reject',()=>true,moveRun);
 mutant('receipt-retire-then-reuse-id',x=>x.intervals[0].receipts=[retire(1,'a','global/cardPile'),birth(2,'a','seat/0/h')],'reject',()=>true,moveRun);
 mutant('receipt-final-zone-differs',x=>x.intervals[0].receipts=[move(1,'a','global/cardPile','global/discardPile')],'reject',()=>true,moveRun);
 mutant('receipt-unknown-zone-holds',x=>x.intervals[0].receipts[0].to='global/removed-not-observed','hold',r=>r.transitions[0].moveReplay==='hold',moveRun);
 mutant('missing-zone-prevents-conditional-replay',x=>delete x.checkpoints[1].state.zones.special,'hold',r=>r.transitions[0].moveReplay==='hold',moveRun);
 const rawSecret='synthetic-private-physical-id-987654321';const secretReport=check(run([cp(0,state({deck:[rawSecret],h0:[]}))]));if(JSON.stringify(secretReport).includes(rawSecret))throw Error('raw identity leaked');
 cases.push({name:'aggregate-report-no-raw-identity',verdict:secretReport.verdict});
 return {scope:'synthetic checker controls only',total:cases.length,rejects:cases.filter(x=>x.verdict==='reject').length,holds:cases.filter(x=>x.verdict==='hold').length,cases};
}
