import {projections,admissible} from './boundaries.mjs';
import {processor} from '../coverage-api.mjs';
import {model} from '../adjudicate.mjs';
import {hash} from '../coverage-input.mjs';
import {str,obj,schemaFor} from '../consolidate.mjs';
import assert from 'node:assert/strict';

const instructions='只按原文和明确给出的域假设，独立为每个编号计算预期输出。不使用任何程序输出或既有评价。predicted用JSON字符串表示一个布尔值、一个整数或一个两整数数组，例 true 或 3 或 [2,1]。禁止返回其他文本。';
const domains=[
 'compulsory 代表弃牌阶段，cost 代表技能明确要求弃置，均发生弃置事件。used 表示此受益人在本轮已受益。只问能否提供机会，不问是否接受。',
 'paid 是费用中唯一弃置牌的类型，current 表示仍在发动阶段，family 为待用牌类别，基本牌取杀。锦囊含延时锦囊。只问技能是否给予距离豁免。',
 'order 输出[来源,目标]。filter 输出第二人可否选择。both、none、forward-only、reverse-only分别允许双向、均禁、仅先选对后选、仅后选对先选。',
 'base 是技能拥有者亮出的原点数。deferred-owner 为他主动发动，other-target 为他在其他拼点中被挑战。两种均为拼点，结算最大为13。'
];
export function prepare(records){
 return projections().map((p,i)=>{
   const text=records[p.index].text;assert.equal(hash(text),p.fingerprint);
   return admissible(p).map(({input},j)=>({id:p.index+'n'+j,source:text,domain:domains[i],unit:p.unit,input}));
 });
}
const item=obj({predicted:str});
function validate(b,a){
 for(const r of b){
   const v=JSON.parse(a['s'+r.id].predicted);
   assert(typeof v==='boolean'||Number.isInteger(v)||Array.isArray(v)&&v.length===2&&v.every(Number.isInteger));
 }
}
export const predictor=processor({model,instructions,policy:hash([model,instructions,item]),schema:schemaFor(item),prepare,validate});
if(import.meta.main)await predictor.run();
