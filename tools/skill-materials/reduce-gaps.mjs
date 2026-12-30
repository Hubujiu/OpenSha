import {atoms,processor} from './coverage-api.mjs';
import {hash,read} from './coverage-input.mjs';
import {first,recovered,rules,dsl,obj,str,schemaFor,chunks} from './consolidate.mjs';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {ruleTimings,ruleQueries} from '../../engine/generated.ts';

// Proposed interfaces, not executable operations. Each needs a concrete witness.
export const families={
 A01:'查询阵营、身份及明暗置关系（遵守视野）',
 A02:'切换武将牌明暗置，派发亮将或暗置事件',
 A03:'替换武将或副将并重建绑定',
 A04:'修改势力、身份或阵营关系',
 A05:'重排座次并重算邻接',
 A06:'增减护甲并处理抵扣',
 A07:'直接设置体力或上限，区分回复与失去事件',
 A08:'具名资源账本增减与余额校验',
 A09:'具名附属牌堆出入与私有视野维护',
 A10:'从游戏外引入实体牌，分配唯一标识',
 A11:'更改装备栏或区域的启用状态及容量',
 A12:'挂载无实体的装备并参与装备触发',
 A13:'按属性检索非公开牌区并返回授权结果',
 A14:'覆盖实体牌属性并恢复原值',
 A15:'替换非标准区域牌序或局部洗牌',
 A16:'对动态技能集合授予、封禁或撤销绑定',
 A17:'改变技能内部模式或重置限定状态',
 A18:'捕获未暴露的结算时点和事件载荷',
 A19:'改写挂起事件的来源、目标或结果',
 A20:'插入、重排或中断阶段与回合',
 A21:'改变角色存活状态、复活或退出结算',
 A22:'并发密选、锁定后统一揭示',
 A23:'可回放的非牌随机抽样',
 A24:'保存并按授权读取现有历史未记录的事件快照',
 A25:'修改连环等未暴露的角色状态',
 A26:'原子交换多个区域，禁止中间态触发',
 A27:'覆盖胜负条件并裁决终局',
 A28:'向指定观察者披露或遮蔽私有信息',
 A29:'在非标准时点发起用牌或响应并续接父事件',
 A30:'建立跨角色持续关系并按双方生命周期解除'
};
const wire=readFileSync(new URL('../../engine/ruleset/language.ts',import.meta.url),'utf8');
const instructions=rules+'\n'+wire+JSON.stringify({ruleTimings,ruleQueries,families})+
`\n独立反驳前案。proposal中的建议可能完全错误。逐条用实际原文纠错。ops只保留原子目录中适用的id。dsl只列尚缺的通用语法编号。atom列必要的不可分运行时能力编号，逐一排除最接近操作，普通摸牌、弃牌、已有标记、普通条件组合不应新增。near列最接近但不足的原子id。reason中文写明具体反例，复用时简写组合依据，勿复述整句。block仅在有真实外部依赖、无法归类或存疑时写具体未决前提，否则空串。不得强行匹配。每个sID独立作答。先写reason再选分类。`;
const list=values=>({type:'array',items:{type:'string',enum:values},maxItems:12});
const ids=atoms.map(a=>a.id);
const item=obj({reason:{...str,pattern:".+"},ops:list(ids),dsl:list(Object.keys(dsl)),atom:list(Object.keys(families)),near:{type:'array',items:str,maxItems:4},block:str});
export function groups(records,dir){
 const results=[];
 const prior=read(resolve(dir,'report/coverage.json'));
 assert.equal(hash(prior.rows),prior.summary.detailDigest);
 for(const b of recovered(records,dir)){
   const hit=first.cached(dir,b);
   assert(hit,'Complete consolidate.mjs before reduction');
   for(const {id,owner,name,mode,history,clauses} of b)
     results.push({id,owner,name,mode,history,clauses,proposal:hit.answer['s'+id]});
 }
 return chunks(results,14);
}
const validate=(batch,answer)=>{
 for(const {id} of batch){
   const v=answer['s'+id];
   assert(typeof v.reason==='string'&&typeof v.block==='string'&&v.ops.every(o=>ids.includes(o)));
   assert(v.atom.every(k=>Object.hasOwn(families,k))&&v.dsl.every(k=>Object.hasOwn(dsl,k))&&Array.isArray(v.near));
 }
};
const config={splitOnTruncation:true,policy:hash([instructions,item]),instructions,schema:schemaFor(item),validate,prepare:groups};
export const second=processor(config);
export function groupsReady(records,dir){
 return groups(records,dir).flatMap(b=>second.cached(dir,b)?[b]:chunks(b,4));
}
if(import.meta.main)await (process.env.P0_SPLIT==='1'?processor({...config,prepare:groupsReady}):second).run();
