// SPDX-License-Identifier: GPL-3.0-only
// Execute exact original settlement methods in a bounded VM on fresh
// synthetic two-seat boards. No complete UI/game.over implementation.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {createContext,Script} from 'node:vm';
import {strict as assert} from 'node:assert';
import {execFileSync} from 'node:child_process';
const SOURCE='8bacf20aa4be118c50b573678a53b12bf7e34280';
const TREE='295b698d6407be077fbb1d3b25c6d5237e4f1490';
const files={
 identity:{path:'apps/core/mode/identity.js',blob:'15de4e8e4885e9fe0076bc39c6cfb34f84ad7799'},
 get:{path:'apps/core/noname/get/index.js',blob:'2aa678d3d8be792ec9972784fe00c9f9192797b5'},
 player:{path:'apps/core/noname/library/element/player.js',blob:'4351b4824b6c4b7128d1009d9c981271734c78fe'},
};
const sha=x=>createHash('sha256').update(x).digest('hex');
const gitBlob=b=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');
const sourceRoot=resolve(process.argv[2]??'');
const git=(...args)=>execFileSync('git',['-C',sourceRoot,...args],{encoding:'utf8'}).trim();
assert.equal(git('rev-parse','HEAD'),SOURCE);
assert.equal(git('rev-parse','HEAD^{tree}'),TREE);
assert.equal(git('status','--porcelain'),'');
function pinned(bytes,want){assert.equal(gitBlob(bytes),want,'source blob mismatch');return bytes.toString('utf8');}
const input={};let sourceTamperRejects=0;
for(const [key,ref] of Object.entries(files)){
 const b=readFileSync(resolve(sourceRoot,ref.path));
 input[key]=pinned(b,ref.blob);
 const altered=Buffer.from(b);altered[0]^=1;
 assert.throws(()=>pinned(altered,ref.blob),/source blob mismatch/);sourceTamperRejects++;
}
function exactMethod(name,key,from,to,first,last){
 const raw=input[key].split('\n').slice(from-1,to).join('\n');
 const lines=raw.split('\n');
 assert.equal(lines[0].trim(),first,name);
 assert.equal(lines.at(-1).trim(),last,name);
 return {name,key,from,to,raw,sha256:sha(raw)};
}
const nativeResult=exactMethod('checkResult','identity',820,976,'checkResult() {','},');
const nativeOnline=exactMethod('checkOnlineResult','identity',983,1002,'checkOnlineResult(player) {','},');
const nativePopulation=exactMethod('population','get',4658,4660,'population(identity) {','}');
const nativeLife=exactMethod('isAlive/isDead','player',13080,13085,'isAlive() {','}');
const methods=[nativeResult,nativeOnline,nativePopulation,nativeLife];
function script(ctx,code){return new Script(code,{filename:'settlement-oracle.vm.js'}).runInContext(ctx,{timeout:1500});}
// Host input is deliberately limited to a synthetic standard two-player
// board. No rule-bearing helper is substituted: population and life
// predicates are original exact source methods. classList is a DOM-state
// membership fixture, while over/showIdentity are observation boundary spies.
function fixture(board,clientSeat,trueMeSeat,onlineSeat){
 assert.deepEqual(board.map(p=>p.seat),['0','1']);
 assert.deepEqual(board.map(p=>p.identity),['zhu','fan']);
 assert(board.every(p=>typeof p.dead==='boolean'));
 const ctx=createContext(Object.create(null),{codeGeneration:{strings:false,wasm:false}});
 ctx.fixture=structuredClone({board,clientSeat,trueMeSeat,onlineSeat});
 script(ctx,'globalThis.__Life = class {\n'+nativeLife.raw+'\n};');
 script(ctx,'globalThis.__Population = class {\n'+nativePopulation.raw+'\n};');
 script(ctx,'globalThis.__settlement = ({\n'+nativeResult.raw+'\n'+nativeOnline.raw+'\n});');
 script(ctx,
  'globalThis.__over=[];globalThis.__reveals=0;'+
  'globalThis.__players=fixture.board.map(row=>Object.assign(new __Life(),{seat:row.seat,identity:row.identity,classList:{contains(name){return name==="dead"&&row.dead;}}}));'+
  'globalThis._status={mode:"normal"};'+
  'globalThis.game={players:__players.filter(p=>p.isAlive()),dead:__players.filter(p=>p.isDead()),zhu:__players[0],'+
  'me:__players.find(p=>p.seat===fixture.clientSeat),showIdentity(){__reveals++;},over(...args){__over.push(args);}};'+
  'if(fixture.trueMeSeat!==null)game.me._trueMe=__players.find(p=>p.seat===fixture.trueMeSeat);'+
  'globalThis.get=new __Population();'+
  'globalThis.__board=()=>__players.map(p=>({seat:p.seat,identity:p.identity,dead:p.isDead()}));'
 );
 const before=JSON.parse(script(ctx,'JSON.stringify(__board())'));
 assert.deepEqual(before,board);
 const population=JSON.parse(script(ctx,'JSON.stringify({fan:get.population("fan"),zhong:get.population("zhong"),nei:get.population("nei"),total:get.population()})'));
 const effective=script(ctx,'(game.me._trueMe||game.me).seat');
 let evaluation=null;
 if(onlineSeat===null)script(ctx,'__settlement.checkResult()');
 else evaluation=script(ctx,'__settlement.checkOnlineResult(__players.find(p=>p.seat===fixture.onlineSeat))');
 const after=JSON.parse(script(ctx,'JSON.stringify(__board())'));
 assert.deepEqual(after,before,'source board unexpectedly mutated');
 const calls=JSON.parse(script(ctx,'JSON.stringify(__over)')),reveals=script(ctx,'__reveals');
 assert(calls.length<=1);
 assert(calls.every(args=>args.length===1&&typeof args[0]==='boolean'),'unmodeled local result shape');
 return {mode:'identity/normal',clientSeat,perspectiveSeat:onlineSeat===null?effective:onlineSeat,
  resultKind:onlineSeat!==null?'online-player-evaluation':calls.length?'local-game-over-argument':'no-local-game-over-call',
  result:onlineSeat!==null?evaluation:(calls[0]?.[0]??null),localGameOverCalls:calls.length,
  showIdentityCalls:reveals,boardDigest:sha(JSON.stringify(before)),population,fullModeAcceptance:false};
}
const board=(lordDead,rebelDead)=>[{seat:'0',identity:'zhu',dead:lordDead},{seat:'1',identity:'fan',dead:rebelDead}];
const cases=[
 {id:'lord-survives-local-lord',board:board(false,true),client:'0',trueMe:null,online:null,expected:true,seat:'0'},
 {id:'same-board-local-rebel',board:board(false,true),client:'1',trueMe:null,online:null,expected:false,seat:'1'},
 {id:'rebel-client-trueMe-lord',board:board(false,true),client:'1',trueMe:'0',online:null,expected:true,seat:'0'},
 {id:'lord-client-trueMe-rebel',board:board(false,true),client:'0',trueMe:'1',online:null,expected:false,seat:'1'},
 {id:'opposing-alive-local-lord',board:board(false,false),client:'0',trueMe:null,online:null,expected:null,seat:'0'},
 {id:'opposing-alive-local-rebel',board:board(false,false),client:'1',trueMe:null,online:null,expected:null,seat:'1'},
 {id:'lord-dead-local-lord',board:board(true,false),client:'0',trueMe:null,online:null,expected:false,seat:'0'},
 {id:'same-lord-dead-board-local-rebel',board:board(true,false),client:'1',trueMe:null,online:null,expected:true,seat:'1'},
 {id:'opposing-alive-online-lord',board:board(false,false),client:'0',trueMe:null,online:'0',expected:true,seat:'0'},
 {id:'opposing-alive-online-rebel',board:board(false,false),client:'0',trueMe:null,online:'1',expected:false,seat:'1'},
];
const results=cases.map(c=>{
 const r=fixture(c.board,c.client,c.trueMe,c.online);
 assert.equal(r.result,c.expected,c.id);
 assert.equal(r.perspectiveSeat,c.seat,c.id);
 assert.equal(r.localGameOverCalls,c.online===null&&c.expected!==null?1:0,c.id);
 assert.equal(r.showIdentityCalls,r.localGameOverCalls,c.id);
 assert.equal(r.resultKind,c.online!==null?'online-player-evaluation':c.expected!==null?'local-game-over-argument':'no-local-game-over-call',c.id);
 return {fixture:c.id,...r};
});
const [lord,rebel,aliasLord,aliasRebel,liveLord,liveRebel,deadLord,deadRebel,onlineLord,onlineRebel]=results;
assert.equal(lord.boardDigest,rebel.boardDigest);assert.equal(lord.boardDigest,aliasLord.boardDigest);assert.equal(lord.boardDigest,aliasRebel.boardDigest);
assert.notEqual(lord.result,rebel.result);assert.equal(aliasLord.result,lord.result);assert.equal(aliasRebel.result,rebel.result);
assert.equal(liveLord.boardDigest,liveRebel.boardDigest);assert.equal(liveLord.boardDigest,onlineLord.boardDigest);assert.equal(liveLord.boardDigest,onlineRebel.boardDigest);
assert.equal(liveLord.localGameOverCalls+liveRebel.localGameOverCalls+onlineLord.localGameOverCalls+onlineRebel.localGameOverCalls,0);
assert.equal(deadLord.boardDigest,deadRebel.boardDigest);assert.notEqual(deadLord.result,deadRebel.result);
const receipt={schema:'opensha/noname-settlement-method-oracle/1',source:{commit:SOURCE,tree:TREE,files},methods:methods.map(({raw,...m})=>m),
 scope:'exact source checkResult/checkOnlineResult, exact source population/life methods, fresh synthetic board and game.over/showIdentity observation spies; not native whole game/UI settlement',
 sourceTamperRejects,results,globalWinnersProven:false,legalTerminalResultOfActualGameProven:false,productionEligible:false};
if(process.env.SETTLEMENT_RECEIPT)writeFileSync(process.env.SETTLEMENT_RECEIPT,JSON.stringify(receipt,null,2)+'\n');
console.log(JSON.stringify({originalMethodsExecuted:methods.length,localSourceInvocations:8,onlineSourceInvocations:2,
 localTerminalCalls:results.filter(r=>r.localGameOverCalls).length,nonterminalLocalCalls:results.filter(r=>r.resultKind==='no-local-game-over-call').length,
 sourceTamperRejects,sameTerminalBoardOppositePerspective:true,trueMeEffectivePerspective:true,onlineEvaluationIsNotTerminal:true,globalWinnersProven:false,fullModeAcceptance:false,results}));
