// Small executable projections. The reference predicates are independently
// transcribed observations at the pinned revision, not a second game engine.
import '../../../engine/game.ts';
import {act,createGame,legalActions} from '../../../engine/index.ts';
import {unifiedIdentity} from '../../../standard/unified-identity.ts';
import {productionCatalog} from '../../../engine/skill-dsl/catalog.ts';
import {viewAs} from '../../../engine/atomic/queries.ts';
import {resumeReaction} from '../../../engine/atomic/counters.ts';
import {cardCode} from '../../../engine/skill-dsl/counters.ts';
import {nextOpponent} from '../../../engine/skill-dsl/phase-book.ts';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {hash} from '../coverage-input.mjs';

const cases=[
 [110,20436,100004,'倾国','0f084382899f210b22c02a62844a4b5e8692446165e9e893fc50780d126ed43d'],
 [392,43277,2600001,'刚烈','f75638af099015a5debd5037cbc8d70183f0deee59636c95e0b0191370de63c7'],
 [560,30022,2000002,'整辎','03aa53ba7cee5709e2f5e3ca655cef8ea4449ed4d70a37d6387b668d251bc24e'],
 [561,29815,2000001,'神速','9947262c385920f484d1011d3c50d78bd9c0fcae79806aea8c173eb6d6656275'],
 [1287,20087,100005,'倾国','0f084382899f210b22c02a62844a4b5e8692446165e9e893fc50780d126ed43d']
];
const programs=new Map(productionCatalog.heroes.flatMap(h=>h.skills.flatMap(s=>s.programs.map(p=>[p.executable.id,p.executable]))));
const check=(input,expected,actual)=>({input,expected,actual,differs:JSON.stringify(expected)!==JSON.stringify(actual)});
function source(path,...anchors){
 const text=readFileSync(new URL('../../../'+path,import.meta.url),'utf8');
 const lines=anchors.map(s=>{
   const pos=text.indexOf(s);
   assert(pos>=0,path+' '+s);
   return text.slice(0,pos).split('\n').length;
 });
 return {path,lines,sha256:hash(text)};
}
function move(g,type,index){
 const action=legalActions(g).find(a=>a.type===type&&(index===undefined||a.index===index));
 assert(action,'Missing '+type+' at '+g.prompt?.kind);
 return act(g,action);
}
function start(page){
 const roster=[363,3833,1536,page,2078].map(id=>'msgs-'+id+'-classic');
 let g=createGame(unifiedIdentity(roster),8);
 while(g.draft)g=move(g,'choose');
 assert.equal(g.players[4].general.versionKey,roster[3]);
 return g;
}
function dodge(a){
 const rows=[];
 const path=[source('engine/atomic/queries.ts','function viewAs','printedColor:color(printed)'),
   source('engine/rules.ts','for(const row of viewAs','const ids = [...p.hand, ...p.storage]')];
 for(const zone of ['hand','storage','equipment'])for(const raw of ['♠','♥'])for(const suit of ['♠','♥']){
   const p={seat:0,general:{versionKey:a.versionKey,skills:[a.key]},hand:zone==='hand'?[0]:[],
     storage:zone==='storage'?[0]:[],equipment:zone==='equipment'?{weapon:0}:{}};
   const physical={name:'杀',effect:{kind:'attack',aim:'other'},suit:raw};
   const answer=viewAs(p,0,{...physical,suit},physical,false,false);
   rows.push(check({zone,printedSuit:raw,effectiveSuit:suit},zone!=='equipment'&&suit==='♠',
     answer.some(r=>r.id===a.id&&r.value==='闪')));
 }
 return {rows,path,unit:'材料能否在视为查询中转换成闪。只将可使用的存牌映射至 s，花色变化作为局部查询输入。',
   reference:'apps/core/character/standard/skill.js#L898 qingguo；standard/character.js#L70 与 sb/character.js#L226 均绑定此键。apps/core/noname/get/index.js#L3436 按持有者修正花色，#L3931 区分 h、s。',
   explain:a.id===100004?'谋版只读印刷色并排除存牌，同一技能的参考实现接受 hs 区且按生效颜色判断。':'标准版在手牌、可使用存牌及装备对照中按生效颜色筛选，与参考实现的材料范围一致。'};
}
function reaction(a){
 const rows=[],base=start(13676);
 const path=[source('engine/atomic/counters.ts','function chooseReaction','const follow=first&&','const follow=q.stage','function afterHit'),
   source('engine/skill-dsl/counters.ts','const paidColour','const compareHands')];
 // Local continuations with both players alive. The extra discard is accepted,
 // never cancelled. Equality is evaluated after the hit has finished resolving.
 function step(stage,options={}){
   const {black=true,equal=true,hasSource=true}=options;
   const g=structuredClone(base),seq=g.sequence,p=g.players[4];
   if(!equal)g.drawPile.push(g.players[1].hand.pop());
   assert.equal(p.hand.length===g.players[1].hand.length,equal);
   const card=p.hand.find(i=>['♠','♣'].includes(g.scenario.cards[i].suit)===black);
   assert.notEqual(card,undefined);
   g.prompt=null;
   g.counterPending=[{stage,seq,program:a.id,owner:4,source:hasSource?2:0,amount:1,turn:g.turn.number,index:0}];
   resumeReaction(g,{kind:'damageResponse',seq,stage,value:stage==='choose'?2:cardCode(4,card)});
   return g;
 }
 for(const hasSource of [true,false]){
   const g=step('wait',{hasSource});
   rows.push(check({axis:'menu',hasSource},hasSource,g.prompt?.kind==='pick'));
 }
 for(const stage of ['pay','extra'])for(const black of [false,true]){
   const g=step(stage,{black});
   assert.equal(g.stack.at(-1).kind,'discard');
   rows.push(check({axis:'resume-after-discard',stage,black},black,g.counterPending?.[0].stage==='afterPay'));
 }
 for(const equal of [false,true]){
   const g=step('afterHit',{equal});
   rows.push(check({axis:'offer-discard-after-damage',equal},equal,g.counterPending?.[0].stage==='extra'));
 }
 for(const stage of ['choose','afterPay']){
   const g=step(stage),hit=g.stack.at(-1);
   assert.equal(hit.kind,'damage');
   rows.push(check({axis:'damage-and-check-hands-afterward',stage},[4,1,1,true],
     [hit.source,hit.target,hit.damage,g.counterPending?.[0].stage==='afterHit']));
 }
 return {rows,path,unit:'伤害来源有效性、弃牌及伤害后的续接。局部挂起帧，双方有可弃牌且存活，追加弃牌时选择执行。',
   reference:'apps/core/character/sb/skill.js#L3299 sbganglie，#L3404 起两个分支交替调用。sb/character.js#L85 绑定。',
   explain:'参考实现要求伤害来源在场。黑色弃牌与伤害后等手牌可以继续交替。宿主在追加分支后停止，并允许无来源时弃自己的牌。'};
}
function phasePath(){
 return [source('content/phase-hooks.ts','opening:[','closing:['),
   source('engine/game.ts','if (g.turn.skipped.includes(phase))','visitPhase(g,"opening")'),
   source('engine/atomic/phase-costs.ts','function buyPhases','function commitAttack','function offerSettlement','function settleTurn')];
}
function settlement(a,opening){
 const rows=[],play=move(opening,'choose',opening.prompt.options.length-1);
 assert.equal(play.prompt.kind,'play');
 assert.equal(play.players[4].maxHp,4);
 for(const hp of [3,4])for(const dealt of [hp-1,hp,hp+1])for(const skipEnd of [false,true]){
   let g=structuredClone(play);
   Object.assign(g.players[4],{hp,linked:true,faceDown:true});
   g.turn.dealt=dealt;
   if(skipEnd)g.turn.skipped.push('end');
   g=move(g,'end');
   while(g.prompt?.kind==='discard'&&g.turn.number===play.turn.number)g=move(g,'discard');
   if(skipEnd)assert(g.events.some(e=>e.type==='skip'&&e.phase==='end'&&e.actor===4));
   const offered=g.turn.number===play.turn.number&&g.prompt?.options?.[0]?.steps?.[0]?.id===a.id;
   if(!offered)assert(g.turn.number>play.turn.number);
   rows.push(check({axis:'offer',hp,dealt,skipEnd},hp<4&&dealt>=hp,offered));
   if(offered&&hp<4){
     const p=move(g,'choose',0).players[4];
     rows.push(check({axis:'settle',hp,dealt,skipEnd},[hp+1,false,false],[p.hp,p.linked,p.faceDown]));
   }
 }
 return {rows,path:phasePath(),unit:'本回合的询问与执行后的体力、连环及翻面。注入伤害总量、姿态和跳阶段条件，再由宿主推进。',
   reference:'apps/core/character/sb/skill.js#L1286 sbzhengzi，sb/character.js#L27 绑定。apps/core/noname/library/element/content.ts#L4939 在阶段列表完成后触发 phaseEnd。',
   explain:'参考实现要求已受伤，回合结束时判断。宿主在结束阶段入口判断，满体力仍可询问，跳过结束阶段时错过回合结束询问。'};
}
function exchange(a,opening){
 const rows=[];
 const phaseRows=opening.events.filter(e=>e.actor===4&&e.turn===opening.turn.number&&e.type==='phase');
 rows.push(check({axis:'already-entered-prepare-when-offered'},false,phaseRows.some(e=>e.phase==='prepare')));
 const choices=opening.prompt.options.slice(0,-1);
 assert.equal(choices.length,7);
 const groups=[['judge','draw'],['draw','play'],['play','discard']];
 for(let mask=1;mask<=7;mask++){
   const choice=choices.findIndex(o=>o.steps[0].mask===mask);
   assert(choice>=0);
   const g=move(opening,'choose',choice);
   const costs=groups.filter((_,i)=>mask&(1<<i));
   const target=g.prompt.options[0].steps[0];
   assert.equal(target.stage,'attack');
   rows.push(check({axis:'skip-union',mask},Array.from(new Set(costs.flat())),g.turn.skipped));
   rows.push(check({axis:'face-down-before-first-attack',mask},false,g.players[4].faceDown));
   const receipt=move(g,'choose',0).phaseReceipt;
   assert.equal(receipt.stage,'attack');
   rows.push(check({axis:'first-attack-unanswerable',mask},costs[0].includes('play'),receipt.blocked));
 }
 for(const prior of [0,1,null]){
   rows.push(check({axis:'next-target',prior},[0,1,2,3].filter(i=>i!==prior),nextOpponent(a,4,prior,[0,1,2,3,4])));
 }
 return {rows,path:phasePath(),unit:'询问与准备阶段的先后、跳阶段并集、首张杀前的姿态与响应限制、相邻目标排除。起始正面且无预先跳过。',
   reference:'apps/core/character/sb/skill.js#L1120 sbshensu，sb/character.js#L27 绑定。apps/core/noname/library/element/content.ts#L4867 的 phaseBegin 早于阶段列表。技能在杀循环结束后翻面。',
   explain:'宿主进入准备阶段才询问，有重叠费用时首张杀之前已翻面。参考实现在回合开始询问，完成杀的循环后才翻面。'};
}
export function early(){
 const opening=move(move(start(14396),'end'),'discard');
 assert.equal(opening.prompt.options[0].steps[0].id,2000001);
 return cases.map(([index,revision,id,name,fingerprint],i)=>{
   const a=programs.get(id);
   assert(a,'Missing installed program '+id);
   const result=[dodge,reaction,settlement,exchange,dodge][i](a,opening);
   assert(result.rows.some(r=>!r.differs));
   return {index,revision,id,name,fingerprint,programHash:hash(a),...result};
 });
}
if(import.meta.main)for(const x of early())console.log(x.index,x.rows.length,x.rows.filter(r=>r.differs).length);
