// Local fixtures for response, injury and end windows. Only the actions in
// move() have traversed a full legal prefix. Other rows inject their named
// precondition at the indicated production boundary, without a replay claim.
import '../../../engine/game.ts';
import {productionCatalog} from '../../../engine/skill-dsl/catalog.ts';
import {act,createGame,legalActions} from '../../../engine/index.ts';
import {unifiedIdentity} from '../../../standard/unified-identity.ts';
import {popEffect} from '../../../engine/atomic/stack.ts';
import {answer,resolveReply} from '../../../engine/responses.ts';
import {commit} from '../../../engine/use.ts';
import {distanceReduction,nearbyTargets,ignoresArmor} from '../../../engine/atomic/history.ts';
import {startEvent} from '../../../engine/atomic/events.ts';
import {offerRecord} from '../../../engine/atomic/reserves.ts';
import {resumeOffer} from '../../../engine/atomic/offers.ts';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {hash} from '../coverage-input.mjs';

const cases=[
 [1841,38822,400003,'奔袭','df2f660d11951969c4f96c7f5870c1162961dfe700bb78119457aa5624a156b4'],
 [1935,19866,300010,'铁骑','f63f8cf47f86a11c7d1841d532923696adb0a933655bdcc76e1ea0f4934dc725'],
 [1976,20131,300005,'刚烈','1c3fa1eefc72c1f8795d76cf89c24dcb818ab9176caf763f5f5851896b465b95'],
 [2156,36458,900006,'励战','52822ef96b746d4079d1723ccaaa993cd015b50574eff1a302d7d5f46de4d2ba'],
 [2195,43416,1300001,'设伏','dd5955951eb89527d8de51de0b0a25be04655468e03af431e877955adf4ed296']
];
const check=(input,expected,actual)=>({input,expected,actual,differs:JSON.stringify(expected)!==JSON.stringify(actual)});
const reference=(pack,key,line,note)=>'apps/core/character/'+pack+'/skill.js#L'+line+' '+key+' '+note;
function source(path,...needles){
 const text=readFileSync(new URL('../../../engine/'+path,import.meta.url),'utf8');
 const lines=needles.map(needle=>{
   const at=text.indexOf(needle);
   assert(at!==-1,path+' '+needle);
   return text.slice(0,at).split('\n').length;
 });
 return {path:'engine/'+path,lines,sha256:hash(text)};
}
function move(g,type,match=()=>true){
 const action=legalActions(g).find(a=>a.type===type&&match(a));
 assert(action,'No legal '+type);
 return act(g,action);
}
function draft(seed,pages=[363,3833,2224,14396,1536]){
 let g=createGame(unifiedIdentity(pages.map(id=>'msgs-'+id+'-classic')),seed);
 while(g.draft)g=move(g,'choose');
 assert.equal(g.prompt.kind,'play');
 return g;
}
const play=(g,name,target)=>move(g,'play',a=>a.target===target&&g.scenario.cards[a.card].name===name);
function take(g,name){
 const i=g.drawPile.findIndex(c=>g.scenario.cards[c].name===name);
 assert(i!==-1,name);
 return g.drawPile.splice(i,1)[0];
}
function local(base,a){
 const g=structuredClone(base);
 g.prompt=null;
 const p=g.players.find(t=>t.general.versionKey===a.versionKey);
 assert(p);
 g.turn.seat=p.seat;
 return {g,p,other:(p.seat+1)%g.players.length};
}
function reply(g,actor,source,kind){
 const card=take(g,kind==='evade'?'杀':'决斗');
 g.resolving.push(card);
 const attack={kind:'attack',source,target:actor,card,damage:1,nature:'normal'};
 const q=kind==='evade'?{kind,actor,source,card,damage:1,nature:'normal',attack}:
   {kind,actor,use:{actor:source,target:actor,card},cancelled:false,rest:[]};
 const id=take(g,kind==='evade'?'闪':'无懈可击');
 g.players[actor].hand.push(id);
 answer(g,q,{type:'respond',actor,card:id,at:g.revision});
 if(!g.prompt){
   const task=popEffect(g);
   assert.equal(task.kind,'resolveReply');
   resolveReply(g,task.prompt,task.reply);
 }
}
function history(a,base){
 const path=[source('atomic/history.ts','function observeUse','q.kind!=="counter"','function distanceReduction','function nearEffects'),
   source('responses.ts','observeUse(g,actor,q,reply)','function resolveReply'),source('use.ts','observeUse(g,actor)')];
 const rows=[];
 for(const kind of ['play','counter','evade'])for(const ownTurn of [true,false]){
   if(kind==='play'&&!ownTurn)continue;
   const {g,p,other}=local(base,a);
   if(!ownTurn)g.turn.seat=other;
   assert.equal(distanceReduction(g,p.seat),0);
   if(kind==='play'){
     const card=take(g,'杀');
     p.hand.push(card);
     commit(g,{actor:p.seat,target:other,card});
   }else reply(g,p.seat,other,kind);
   const expected=ownTurn?[1,1,true]:[0,0,false];
   rows.push(check({kind,ownTurn},expected,[distanceReduction(g,p.seat),nearbyTargets(g,p.seat),ignoresArmor(g,p.seat,other)]));
 }
 return {path,rows,unit:'五人无坐骑，首张使用后 [距离减值, 杀额外目标数, 无视防具]',
   reference:reference('yijiang','benxi',7014,'按当前回合 countUsed()。apps/core/card/standard.js#L165 使用闪，apps/core/noname/library/element/content.ts#L10004 计入使用统计。'),
   explain:'普通闪响应在本回合也构成使用。宿主响应历史只接纳无懈可击。未模拟引出本回合闪的整条事件链。'};
}
function cavalry(a){
 const path=[source('use.ts','armor === "藤甲"','eventRules(p,"beforeEvasion")'),source('atomic/events.ts','function startEvent')];
 const rows=[],initial=draft(0);
 for(const armor of [false,true])for(const target of [1,2]){
   const g=structuredClone(initial),t=g.players[target];
   assert.equal(g.players[g.turn.seat].general.versionKey,a.versionKey);
   if(armor)t.equipment.armor=take(g,'藤甲');
   const dodge=t.hand.some(i=>g.scenario.cards[i].name==='闪');
   const state=play(g,'杀',target);
   if(armor)assert(state.events.some(e=>e.type==='immune'&&e.actor===target));
   rows.push(check({armor,dodge},true,state.prompt?.kind==='pick'&&state.prompt.title===a.key));
 }
 return {path,rows,unit:'普通杀指定单个目标后，是否询问判定',
   reference:reference('standard','tieji',1504,'useCardToPlayered 只要求杀，早于 apps/core/card/extra.js#L1280 tengjia3 的 shaBefore。'),
   explain:'目标没有闪仍可触发。局部装备藤甲后，宿主先免疫，跳过指定目标后的判定机会。'};
}
function retaliation(a,base){
 const path=[source('skills.ts','eventRules(p,"injured")','startEvent(g,{id:e.reaction'),source('atomic/events.ts','function enabled','const source=ctx.source!=null','!enabled(a,source')];
 const rows=[];
 for(const state of ['alive','dead','absent'])for(const amount of [1,2]){
   const {g,p,other}=local(base,a);
   if(state==='dead')g.players[other].life='dead';
   const before=g.stack.length;
   startEvent(g,{id:a.id,actor:p.seat,source:state==='absent'?undefined:other,amount,costs:[]});
   rows.push(check({state,amount},1,g.stack.slice(before).filter(e=>e.kind==='eventChoice'&&e.id===a.id).length));
 }
 return {path,rows,unit:'受伤者存活，一次伤害发起的可选判定数',
   reference:reference('standard','ganglie',473,'damageEnd 发起判定，仅判定后追加效果才要求来源在场。'),
   explain:'宿主在发起判定前即要求来源存活，导致无来源和来源已死时失去判定机会。'};
}
function encouragement(a){
 const path=[source('game.ts','queueEndOffers(g)','resumeOffer(g)'),source('atomic/offers.ts','function validGroup','function resumeOffer','offerAt("ownerEnd"')];
 const rows=[];
 const g=draft(4),owner=g.turn.seat;
 assert.equal(g.players[owner].general.versionKey,a.versionKey);
 const other=move(move(play(g,'决斗',1),'pass'),'end');
 assert.equal(other.prompt.title,'骁果');
 for(const pay of [false,true]){
   const state=move(other,'choose',a=>a.index===(pay?0:other.prompt.options.length-1));
   assert.equal(state.stack.at(-1).kind,'phaseBody');
   assert.equal(state.stack.at(-1).phase,'end');
   const targets=state.prompt.options.flatMap(o=>o.target===undefined?[]:[o.target]);
   rows.push(check({pay},pay?[owner,1]:[1],targets));
 }
 for(const wounds of [[],[owner],[1],[owner,1]])for(const skipped of [false,true]){
   const state=structuredClone(g);
   state.prompt=null;
   state.turn.phase='end';
   if(skipped)state.turn.skipped.push('end');
   for(const i of wounds)state.players[i].hp--;
   state.stack.push({kind:'phaseBody',phase:'end'});
   resumeOffer(state);
   const targets=state.prompt?.options.flatMap(o=>o.target===undefined?[]:[o.target])??[];
   rows.push(check({wounds,skipped},skipped?[]:wounds,targets));
 }
 return {path,rows,unit:'结束阶段入口，当前可选的伤者座次列表',
   reference:reference('sp','lizhan',36348,'phaseJieshuBegin 按当时已受伤者筛选，非结束阶段结束后。'),
   explain:'对齐结束阶段开始时的候选筛选。前两例由骁果先结算的实际路径生成，未要求不同引擎同一时点的多技能优先级完全相同。'};
}
function ambush(a,base){
 const path=[source('atomic/reserves.ts','function names','function offerRecord','function onCommit'),source('use.ts','onCommit(g,u,useStart)'),source('responses.ts','observeUse(g,actor,q,reply)','function resolveReply')];
 const rows=[];
 for(const recorded of [false,true]){
   const {g,p}=local(base,a);
   g.turn.phase='end';
   g.stack.push({kind:'phaseBody',phase:'end'});
   if(recorded){
     const card=p.hand.pop();
     p.fields=[card];
     g.hiddenNames=[{actor:p.seat,name:'杀',card}];
   }
   offerRecord(g);
   const choices=g.prompt.options.map(o=>o.label);
   for(const name of ['杀','闪','无懈可击','乐不思蜀','藤甲','火杀','雷杀']){
     assert(g.scenario.cards.some(c=>c.name===name),name);
     rows.push(check({recorded,name},!['藤甲','火杀','雷杀'].includes(name)&&!(recorded&&name==='杀'),choices.includes(name)));
   }
 }
 for(const kind of ['play','counter','evade'])for(const matching of [false,true]){
   const {g,p,other}=local(base,a);
   g.turn.seat=other;
   const card=p.hand.pop();
   p.fields=[card];
   const name={play:'杀',counter:'无懈可击',evade:'闪'}[kind];
   g.hiddenNames=[{actor:p.seat,name:matching?name:'桃',card}];
   const source=(other+1)%g.players.length;
   if(kind==='play'){
     const id=take(g,'杀');
     g.players[other].hand.push(id);
     commit(g,{actor:other,target:source,card:id});
   }else reply(g,other,source,kind);
   rows.push(check({kind,matching},matching,g.prompt?.actor===p.seat&&g.prompt.title===a.title+' · 移去伏兵'));
 }
 return {path,rows,unit:'能否记录该名称，或回合外是否可对他人的对应使用发动',
   reference:reference('mobile','mbshefu / mbshefu_exclude',2596,'按移去并摸一张的版本选取。getList 去重并排除属性杀的独立牌名，exclude 检查 global useCard。apps/core/card/standard.js#L165 及 #L4344 分别使用闪及无懈可击。'),
   explain:'同名伏兵不得重复。宿主把属性杀独立列名，且闪和无懈可击的响应路径没有触发同名伏兵。'};
}
export function middle(){
 const skills=productionCatalog.heroes.flatMap(h=>h.skills);
 const base=draft(0,[3345,3998,2017,14396,1536]);
 return cases.map(([index,revision,id,name,fingerprint],i)=>{
   const skill=skills.find(s=>s.reference?.skillRevision===revision&&s.reference?.ruleFingerprint===fingerprint);
   const a=skill?.programs.find(p=>p.executable.id===id)?.executable;
   assert(a,name);
   const info=[history,cavalry,retaliation,encouragement,ambush][i](a,base);
   assert(info.rows.some(r=>!r.differs),name);
   return {index,revision,id,name,fingerprint,programHash:hash(a),...info};
 });
}
if(import.meta.main)for(const p of middle())console.log(p.name,p.rows.length,p.rows.filter(r=>r.differs).map(r=>r.input));
