// A new physical card has to survive an ordinary hand-material check.
// Granting permission, tagging an existing ID or moving a card does not grow the universe.
import '../../../engine/game.ts';
import {act,createGame,legalActions} from '../../../engine/index.ts';
import {unifiedIdentity} from '../../../standard/unified-identity.ts';
import {atomicCapabilities} from '../../../engine/atomic/registry.ts';
import {authorizeAtom} from '../../../engine/atomic/access.ts';
import {bindOperation} from '../../../engine/atomic/lower.ts';
import {gateAllows} from '../../../engine/skill-dsl/intercept-book.ts';
import {availableActions} from '../../../engine/atomic/actions.ts';
import assert from 'node:assert/strict';
export function entity(){
 const roster=[363,3833,1536,14396,2078].map(id=>'msgs-'+id+'-classic');
 let g=createGame(unifiedIdentity(roster),8);
 while(g.draft)g=act(g,legalActions(g).find(a=>a.type==='choose'));
 const n=g.scenario.cards.length;
 const writers=atomicCapabilities.filter(a=>a.writes.some(k=>/scenario|universe|catalog|cardId/i.test(k))).map(a=>a.id);
 const examine=card=>{
  const board={...g,players:g.players.map((p,i)=>i?p:{...p,hand:[card]})};
  return authorizeAtom(board,'material',0,card);
 };
 const control=examine(n-1),fresh=examine(n);
 assert.equal(control,'commit');assert.equal(fresh,'invalid');
 assert.deepEqual(writers,[]);
 // Compare the exact same owner in ordinary and extra turns.
 const extra=[false,true].map(flag=>bindOperation({people:[{alive:true}],extra:flag},{},{owner:0},{extraTurn:{who:'owner'}},''));
 assert.deepEqual(extra,[['extraTurn',0],null]);
 // Both inputs are black. The existing material predicate never receives the zone.
 const colour=['hand','equipment'].map(zone=>({zone,allowed:gateAllows(['play'],'play',true,[true])}));
 assert.deepEqual(colour.map(x=>x.allowed),[false,false]);
 // Local eligibility control. No claim of a naturally occurring post-mortem prompt.
 const owner=['alive','dead'].map(life=>availableActions(g,{...g.players[0],life,
   general:{...g.players[0].general,portable:false,skills:['苦肉']}},'early').length);
 assert.deepEqual(owner,[1,0]);
 return {version:492,scenarioSize:n,control,fresh,writers,extra,colour,owner};
}
if(import.meta.main)console.log(entity());
