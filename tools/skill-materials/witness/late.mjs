// Synthetic local states, not complete replays. Rule-side expectations follow
// libnoname/noname 72aaba5314259c2a2adc0b759d38ad483c98c2d2 (mobile/standard/sb).
import {createGame} from '../../../engine/game.ts';
import {productionCatalog} from '../../../engine/skill-dsl/catalog.ts';
import {unifiedIdentity} from '../../../standard/unified-identity.ts';
import {answer} from '../../../engine/responses.ts';
import {commit} from '../../../engine/use.ts';
import {rankFree} from '../../../engine/atomic/sets.ts';
import {issueTicket,openMeters,queueReclaim,runClaim} from '../../../engine/atomic/claims.ts';
import {challengeMenu,runChallenge} from '../../../engine/atomic/challenges.ts';
import {playChoices} from '../../../engine/rules.ts';
import {eventChoice,startEvent,turnBonus} from '../../../engine/atomic/events.ts';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {hash} from '../coverage-input.mjs';

const cases=[
 [2320,29424,800003,'行图','9b00c78f4578af0f0af53e1f4d0e2cbc6a0430552457e690f54dd753345e4068'],
 [2373,30531,2100001,'奸雄','4b318bb93779cf7bda21fb52d41820a3f67c14291bfbeaeaa40992a1695c3d08'],
 [2378,20696,500001,'强袭','78d9eae988b1b805324c968a1e571796179e9e6ec3ed2135eee25ce93decc119'],
 [2551,43433,100010,'谦逊','991501fa538bdfcbe4898fba6d993eab637b2edee90323e5d4bf879c91c23fda'],
 [2628,32681,300004,'裸衣','90f6057c8839e3582f435bdc3b21567a43950e353ffb75ed5ab0554a38a1740e']
];
const programs=new Map(productionCatalog.heroes.flatMap(h=>h.skills.flatMap(s=>s.programs.map(p=>[p.executable.id,p.executable]))));
const check=(input,expected,actual)=>({input,expected,actual,differs:JSON.stringify(expected)!==JSON.stringify(actual)});
function source(file,...needles){
 const path='engine/'+file+'.ts';
 const text=readFileSync(new URL('../../../'+path,import.meta.url),'utf8');
 const lines=needles.map(needle=>{
   const i=text.indexOf(needle);
   assert(i>=0,path+' '+needle);
   return text.slice(0,i).split('\n').length;
 });
 return {path,lines,sha256:hash(text)};
}
function local(table,a,phase='play'){
 const g=createGame(table,3);
 g.players[0].general=g.scenario.identity.generals.find(h=>h.versionKey===a.versionKey);
 assert(g.players[0].general?.skills.includes(a.key),a.key);
 g.draft=null;g.prompt=null;g.stack=[];
 Object.assign(g.turn,{seat:0,number:1,phase,round:1});
 return g;
}
function take(g,match){
 const id=g.drawPile.find(i=>match(g.scenario.cards[i]));
 assert.notEqual(id,undefined);
 g.drawPile.splice(g.drawPile.indexOf(id),1);
 return id;
}
function ranks(table,a){
 const rows=[];
 for(const previous of [0,3,6,12])for(const kind of ['play','counter','evade','duel']){
   for(const current of kind==='play'?[2,3,4,6,12]:[null]){
     const g=local(table,a),p=g.players[0];
     const card=take(g,c=>kind==='play'?c.rank===current&&['draw','attack','equipment','remove','challenge'].includes(c.effect.kind):kind==='duel'?c.name==='杀':c.effect.kind===kind);
     const rank=g.scenario.cards[card].rank;
     g.atlasRank=previous;
     const free=kind==='play'?rankFree(g,p,[card]):null;
     p.hand.push(card);
     if(kind==='play'){
       const effect=g.scenario.cards[card].effect;
       commit(g,{actor:0,card,target:['equipment','draw'].includes(effect.kind)?null:1});
     }else{
       g.turn.seat=1;
       const incoming=take(g,c=>c.name===(kind==='evade'?'杀':'决斗'));
       g.resolving.push(incoming);
       const attack={kind:'attack',source:1,target:0,card:incoming,damage:1,nature:'normal'};
       const prompt=kind==='counter'?{kind,actor:0,use:{actor:1,target:0,card:incoming},cancelled:false,rest:[]}:
         kind==='duel'?{kind,actor:0,source:1,card:incoming}:
         {kind,actor:0,source:1,card:incoming,damage:1,nature:'normal',attack};
       answer(g,prompt,{type:'respond',actor:0,card,at:g.revision});
     }
     const used=kind!=='duel';
     const draw=used&&previous>0&&previous%rank===0?1:0;
     rows.push(check({previous,kind,rank},[kind==='play'?previous>0&&rank%previous===0:null,draw,used?rank:previous],
       [free,g.stack.filter(x=>x.kind==='draw').reduce((n,e)=>n+e.count,0),g.atlasRank]));
   }
 }
 return {rows,path:[source('atomic/sets','function rankFree','function accountRank','function recordRank'),
   source('responses','if(q.kind==="counter")recordRank'),source('use','recordRank(g,p,physical')],
   unit:'[使用次数豁免条件或不适用，摸牌数，更新后点数]，0 表示没有前牌',
   reference:'apps/core/character/mobile/skill.js#L21941 xingtu，按 useCard 更新。apps/core/card/standard.js#L165 闪、#L4344 无懈均为 chooseToUse，#L2159 决斗打出杀为 chooseToRespond。',
   explain:'响应杀使用闪应记为上一张牌，实际仅响应无懈更新。决斗打出的杀不更新。相同点数同时满足两种关系。未覆盖虚拟牌窗口。'};
}
function meter(table,a){
 const rows=[];
 for(const [turn,phase] of [[1,'prepare'],[2,'prepare'],[1,'play']]){
   const g=local(table,a,phase);g.turn.number=turn;
   openMeters(g);
   rows.push(check({stage:'initial',turn,phase},turn===1&&phase==='prepare'?[0,1,2]:[],
     g.prompt?.options.map(o=>o.steps[0].value)??[]));
 }
 for(const marks of [0,1,2])for(const material of [false,true]){
   const g=local(table,a),p=g.players[0];p.balance=marks;
   if(material)g.resolving.push(take(g,c=>c.name==='杀'));
   const ticket=issueTicket(g,{source:1,target:0,materials:g.resolving.slice()},0,1);
   queueReclaim(g,p,ticket);
   runClaim(g,g.stack.pop());
   const options=g.prompt?.options??[];
   rows.push(check({stage:'offer',marks,material},[[3-marks],true],
     [options.flatMap(o=>o.steps.filter(s=>s.stage==='reclaim').map(s=>s.draw)),options.some(o=>o.steps[0].stage==='decline')]));
   g.prompt=null;
   runClaim(g,{id:a.id,actor:0,stage:'debitOffer'});
   rows.push(check({stage:'debitOffer',marks,material},marks>0,!!g.prompt?.options.some(o=>o.steps[0]?.stage==='debit')));
 }
 return {rows,path:[source('atomic/claims','function openMeters','const values=drawInterval','const value=debitMeter'),
   source('skill-dsl/claim-book','const drawInterval=')],
   unit:'初始选择集、[发动时可摸张数集合，能否放弃]、能否移除标记（独立窗口）',
   reference:'apps/core/character/sb/skill.js#L9071 sbjianxiong 与 #L9164 mark。谋曹操采用 3−标记数，与材料中的 1−X 有版本差异。未采用线下版本。',
   explain:'按指定参考实现，发动后摸固定 3−X 张。当前实现为 1 到 X 自选，零标记且无结算牌时无询问。初始仅比选择集及不重复，首回合准备与首回合前的时序不等价。'};
}
function price(table,a){
 const rows=[];
 for(const zone of ['none','hand','equipment']){
   const g=local(table,a),p=g.players[0];
   const card=take(g,c=>c.name==='青釭剑');
   if(zone==='hand')p.hand.push(card);
   if(zone==='equipment')p.equipment.weapon=card;
   challengeMenu(g,0,a.key);
   for(const target of [0,1,2]){
     const options=g.prompt.options.filter(o=>o.target===target);
     const actual=options.map(o=>o.card===undefined?'hp':'weapon').sort();
     const expected=target===1?(zone==='none'?['hp']:['hp','weapon']):target===2&&zone==='equipment'?['hp']:[];
     rows.push(check({zone,target},expected,actual));
   }
   for(const option of g.prompt.options.filter(o=>o.target===1)){
     const h=structuredClone(g);
     h.scenario=g.scenario;h.prompt=null;
     runChallenge(h,option.steps[0]);
     const payment=option.card===undefined?'hp':'weapon';
     rows.push(check({zone,payment,stage:'commit'},[payment==='hp'?['loseHp',1]:['discard',true],['damage',0,1,1]],
       h.stack.slice().reverse().map(e=>e.kind==='damage'?[e.kind,e.source,e.target,e.damage]:[e.kind,e.kind==='discard'?e.card===card:e.amount])));
     challengeMenu(h,0,a.key);
     rows.push(check({zone,payment,stage:'nextOffer'},[false,true],
       [1,4].map(i=>h.prompt.options.some(o=>o.target===i))));
   }
 }
 return {rows,path:[source('atomic/challenges','function offers','function challengeMenu','const price=a.prices[e.price]'),
   source('rules','function attackRange'),source('skill-dsl/challenge-book','const quota=')],
   unit:'可选费用、提交队列、同阶段[原目标可选，新目标可选]，使用五席、武器范围二',
   reference:'apps/core/character/refresh/skill.js#L13733 reqiangxi（mobile/re_dianwei）。apps/core/noname/library/element/player.js#L12728 getEquipRange 排除选作费用的装备。',
   explain:'菜单按费用分别生成选项，每次只提交一种费用。选中的武器不提供射程，目标禁用不扩散至邻座。检查提交队列，未执行濒死后的结算。'};
}
function prohibit(table,a){
 const rows=[];
 for(const face of ['顺手牵羊','乐不思蜀','过河拆桥','决斗'])for(const hand of [0,1])for(const active of [false,true]){
   const g=local(table,a),target=g.players[0],actor=g.players[1];g.turn.seat=1;
   if(!active)target.general=undefined;
   const card=take(g,c=>c.name===face);
   actor.hand.push(card);
   if(hand)target.hand.push(take(g,()=>true));
   else target.equipment.weapon=take(g,c=>c.name==='青釭剑');
   const list=[];playChoices(g,actor,[{card}],list,false);
   rows.push(check({face,hand,active},!active||!['顺手牵羊','乐不思蜀'].includes(face),list.some(x=>x.target===0)));
 }
 return {rows,path:[source('atomic/queries','function prohibits'),source('rules','if (prohibits(t,card.name','function playChoices')],
   unit:'相邻使用者的出牌菜单中能否选中目标，空手时另有可取装备',
   reference:'apps/core/character/standard/skill.js#L1917 qianxun 的 targetEnabled 禁止 shunshou 和 lebu。',
   explain:'只改变目标技能、手牌和牌名。顺手牵羊的无牌限制不会遮蔽技能禁选。未验证目标转移和二次指定。'};
}
function draw(table,a){
 const rows=[];
 for(const normal of [0,1,2,3]){
   const g=local(table,a,'draw');
   // Feed the already resolved draw-query result to the continuation. Also
   // verify its actual construction in the normal two-card scenario.
   startEvent(g,{actor:0,id:a.id});
   const e=g.stack.pop();
   assert.equal(e.kind,'eventChoice');assert.equal(e.normal,2);
   eventChoice(g,{...e,normal});
   const outcomes=g.prompt.options.map(o=>{
     const flags=o.steps.filter(s=>s.kind==='flag').map(s=>s.name);
     return [o.steps.find(s=>s.kind==='draw').count,turnBonus(flags,'slash'),turnBonus(flags,'duel')];
   });
   rows.push(check({normal},normal>0?[[normal-1,1,1],[normal,0,0]]:[[0,0,0]],outcomes));
 }
 return {rows,path:[source('atomic/events','function turnBonus','Math.max(0,n+op[3])','function eventChoice','const normal=a.point'),
   source('game','eventRules(p,"replaceDraw")'),source('use','turnBonus(g.turn.flags,"slash")'),source('responses','turnBonus(g.turn.flags,"duel")')],
   unit:'非固定摸牌数下各分支的[摸牌张数，杀加伤，决斗加伤]，只观察直接伤害',
   reference:'apps/core/character/standard/skill.js#L649 luoyi 与 luoyi2。要求非固定且大于零，发动后少摸一张，非连环的杀与决斗加伤。',
   explain:'正常两张时可放弃，摸牌数按查询结果减一。零张时仍可选加伤。零、一、三张为替换查询结果后的局部输入，不声称标准牌局均可达。未比较结束阶段开始时的失效时点。'};
}
export function late(){
 const table=unifiedIdentity([4367,4647,1065,561,679].map(n=>'msgs-'+n+'-classic'));
 return cases.map(([index,revision,id,name,fingerprint],i)=>{
   const a=programs.get(id);
   assert(a,'Missing program '+id);
   const info=[ranks,meter,price,prohibit,draw][i](table,a);
   assert(info.rows.some(x=>!x.differs),'Missing control '+name);
   return {index,revision,id,name,fingerprint,programHash:hash(a),...info};
 });
}
if(import.meta.main)for(const p of late())console.log(p.index,p.rows.length,p.rows.filter(x=>x.differs).length);
