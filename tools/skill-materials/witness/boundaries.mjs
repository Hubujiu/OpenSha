// Pure projection checks over installed programs. Neither labels nor model votes
// are inputs to the comparison. An unmodelled path must never be counted as equal.
import '../../../engine/game.ts';
import {productionCatalog} from '../../../engine/skill-dsl/catalog.ts';
import {singleBatch,refundAvailable} from '../../../engine/skill-dsl/refunds.ts';
import {distanceFlag,distanceScope,absentFamily} from '../../../engine/skill-dsl/collection-book.ts';
import {duelPair,duelCandidates,pairedDuel} from '../../../engine/skill-dsl/actions.ts';
import {atom} from '../../../engine/atomic/commands.ts';
import {adjusted} from '../../../engine/skill-dsl/staged-book.ts';
import {outcomeOf} from '../../../engine/abilities/private-compare.ts';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {hash} from '../coverage-input.mjs';

const cases=[
 [396,43168,2700001,'清俭','27bae3f76a95f3bb2a053dfd4f611ae5f71cb33cbe419e8adbbb6c5d1b287e06'],
 [1482,43400,1900002,'缮甲','5b62fe7159daa0b13e49721b4ad4435f4a95dcdd79d095cfd9d07784bfbdc0dc'],
 [2052,20517,200007,'离间','7f68619eac17390a1f5433001654c39058fe34354ad6dfbc5ccfc9f3652dd953'],
 [2098,11379,1500001,'明伐','0586a7883ab59eac191bb58cb0b0348670678f251e9664dfa95e23760c4dd5c1']
];
const programs=new Map(productionCatalog.heroes.flatMap(h=>h.skills.flatMap(s=>s.programs.map(p=>[p.executable.id,p.executable]))));
const check=(input,expected,actual)=>({input,expected,actual,differs:JSON.stringify(expected)!==JSON.stringify(actual)});
const source=(path,patterns)=>{
 const text=readFileSync(new URL('../../../engine/'+path,import.meta.url),'utf8');
 const lines=patterns.map(p=>{
   const at=text.search(p);
   if(at<0)throw Error('Re-audit changed host path '+path+' '+p);
   return text.slice(0,at).split('\n').length;
 });
 return {path:'engine/'+path,lines,sha256:hash(text)};
};
function refund(a){
 const path=[source('atomic/apply.ts',[/function discardOwned/,/type:"discard",actor,card/]),
   source('atomic/records.ts',[/discardOwned\(g,p.seat,card/]),source('atomic/refunds.ts',[/m.src!==hand\(b.actor\)/,/singleBatch\(a,b.initialOwed/]),
   source('game.ts',[/completeBatch\(g,discardOptions/,/oneDiscard\(g,action.card/])];
 const rows=[];
 for(const cause of ['compulsory','cost'])for(const zone of ['hand','equipment'])
 for(const count of [1,2])for(const used of [false,true]){
   const expected=count===1&&!used;
   const actual=a.batch[0]===cause&&a.batch[1]===zone&&singleBatch(a,count,count,0)&&refundAvailable(a,0,1,used?[1]:[]);
   rows.push(check({cause,zone,count,used},expected,actual));
 }
 return {path,rows,unit:'是否可询问返还，假定同一轮且牌仍在弃牌堆',explain:'范围被缩成强制手牌弃置。原例只改变受益次数，没有改变弃牌来源。'};
}
function distance(a){
 const path=[source('skill-dsl/collection-book.ts',[/a.distance\[3\].some/]),
   source('intent.ts',[/distanceScope\(discount/,/const normal=limited\?relief/])];
 const rows=[];
 for(const paid of ['装备','锦囊'])for(const current of [true,false])
 for(const family of ['基本','锦囊','延时']){
   const flags=current&&absentFamily(a,[paid]).range?[distanceFlag(a)]:[];
   rows.push(check({paid,current,family},paid!=='锦囊'&&current,distanceScope(a,flags,family)));
 }
 return {path,rows,unit:'本阶段是否获得技能的距离放宽，基本牌取杀',explain:'原例只检查已覆盖的锦囊。费用未含锦囊时，对超出攻击范围的杀仍没有放宽。'};
}
function duel(a){
 const path=[source('atomic/actions.ts',[/s.targets\[k==="target"\?0:1\]/,/duelPair\(op,seat/,/out.push\(atom.duel/]),
   source('skill-dsl/actions.ts',[/allowed\(\.\.\.duelPair/]),source('effects.ts',[/if \(canOpenDuel/])];
 const op=pairedDuel(a);
 assert(op);
 const rows=[];
 for(const [first,second] of [[1,2],[2,1]]){
   const [from,to]=duelPair(op,first,second);
   const effect=atom.duel(from,to,1);
   rows.push(check({first,second,axis:'order'},[second,first],[effect.source,effect.target]));
   for(const pair of ['both','reverse-only','forward-only','none']){
     const allowed=(s,t)=>pair==='both'||(pair==='reverse-only'&&s===second&&t===first)||
       (pair==='forward-only'&&s===first&&t===second);
     const possible=duelCandidates(op,[first,second],[first],allowed);
     rows.push(check({first,second,axis:'filter',pair},allowed(second,first),possible.includes(second)));
   }
 }
 return {path,rows,unit:'[决斗来源, 目标] 或第二人能否入选',explain:'原回复把规则顺序当成实际执行结果。宿主将 target 绑定首选，过滤和结算共用同一顺序。直接进入决斗响应，未在此处验证所有无懈路径。'};
}
function compare(a){
 const path=[source('atomic/staged.ts',[/left=adjusted\(a,original\),right=printed/]),
   source('abilities/private-compare.ts',[/printed\(g,g.players\[target\],b\).rank/]),
   source('atomic/challenges.ts',[/rankResult\(\.\.\.sealed.outcome.ranks/])];
 const rows=[];
 for(const role of ['deferred-owner','other-target'])for(let base=1;base<=13;base++){
   const game={scenario:{cards:[{rank:8,suit:'♥'},{rank:base,suit:'♣'}]},rules:{rules:[]},players:[{},{}],transfers:[],sequence:0};
   const rank=role==='deferred-owner'?adjusted(a,base):outcomeOf(game,0,1,0,1).ranks[1];
   rows.push(check({role,base},Math.min(13,base+2),rank));
 }
 return {path,rows,unit:'无其他点数修正时的拼点点数，按现行上限 13',explain:'原例只覆盖技能发起的延后拼点。另一条拼点路径的被挑战者取印刷点数。'};
}
export function projections(){
 return cases.map(([index,revision,id,name,fingerprint],i)=>{
   const a=programs.get(id);
   assert(a,'Missing installed program '+id);
   const {rows,...info}=[refund,distance,duel,compare][i](a);
   assert(rows.some(x=>!x.differs),'No matching control for '+name);
   return {index,revision,id,name,fingerprint,programHash:hash(a),...info,rows};
 });
}
// Preserve the exploratory grid for the cached blind comparison, but never
// admit a compulsory equipment debit as a legal witness. Cost here means
// an explicit discard event, not a silent debit, use, replacement or recast.
export const admissible=p=>p.rows.filter(({input:x})=>!(x.cause==='compulsory'&&x.zone!=='hand'));
export function verdict(rows,complete=false){
 if(rows.some(x=>check(x.input,x.expected,x.actual).differs))return 'difference';
 return complete&&rows.length?'bounded-match':'unverified';
}
if(import.meta.main)for(const p of projections())console.log(p.name,admissible(p).length,admissible(p).filter(x=>x.differs).length);
