// Independent expected values for the same host observations as the original
// four fixtures. The reference is a human-reviewed transcription, not loaded
// game code. Neither the old label nor the old expectation selects a result.
import assert from 'node:assert/strict';
import {projections,admissible} from './boundaries.mjs';

const revision='72aaba5314259c2a2adc0b759d38ad483c98c2d2';
const rules=new Map([
 [396,{
   reference:'apps/core/character/sb/skill.js#L3429 sbqingjian，sb/character.js#L90。apps/core/noname/library/element/content.ts#L6284 明确弃置的失去事件按 discard 分类，#L11925 的 cards2 包括手牌及装备。',
   explain:'按每个角色本轮使用记录与该次弃置数量判断。明确弃置的费用同样触发，宿主只接受强制手牌弃置。未包括使用、默付或替换装备。',
   expected({cause,zone,count,used}){
     assert(cause==='cost'||cause==='compulsory'&&zone==='hand');
     assert(['hand','equipment'].includes(zone));
     return !used&&count===1;
   }
 }],
 [1482,{
   reference:'apps/core/character/mobile/skill.js#L3134 mbshanjia，mobile/character.js#L134。#L3201 的标记在 phaseChange 到期，#L3251 的 targetInRange 不区分牌类。',
   explain:'采用出牌阶段限一次且按装备区失牌数计算的手机版本。按实际 phaseChange 到期处理。未弃锦囊时本阶段杀也受益，宿主只放宽锦囊类。',
   expected({paid,current,family}){
     assert(['装备','锦囊'].includes(paid)&&['基本','锦囊','延时'].includes(family));
     return current&&paid==='装备';
   }
 }],
 [2052,{
   reference:'apps/core/character/standard/skill.js#L2255 lijian，standard/character.js#L188。filterTarget 与 useCard 均由第二名指向第一名。',
   explain:'第二名必须能对第一名使用决斗。宿主反向检查和结算。此投影只含候选资格与决斗方向，未验证 nowuxie。',
   expected({axis,first,second,pair}){
     assert.notEqual(first,second);
     if(axis==='order')return [second,first];
     assert(axis==='filter'&&['both','reverse-only','forward-only','none'].includes(pair));
     return pair==='both'||pair==='reverse-only';
   }
 }],
 [2098,{
   reference:'apps/core/character/shiji/skill.js#L7030 mingfa，shiji/character.js#L163。#L7134 的 mingfa_add 监听发起方及目标，#L7145 分别修改 num1 或 num2。',
   explain:'非多目标重复轮次的双人拼点，双方身份均适用加二且上限为 13。被挑战时宿主读取印刷点数。此次不推断其他技能修正或多目标拼点行为。',
   expected({role,base}){
     assert(['deferred-owner','other-target'].includes(role)&&Number.isInteger(base)&&base>=1&&base<=13);
     return Math.min(13,base+2);
   }
 }]
]);
export function referenceFour(){
 const hosts=projections();
 assert.deepEqual(new Set(hosts.map(p=>p.index)),new Set(rules.keys()));
 return hosts.map(p=>{
   const rule=rules.get(p.index);
   const rows=admissible(p).map(({input,expected:originalExpected,actual})=>{
     const expected=rule.expected(input);
     return {input,originalExpected,expected,actual,differs:JSON.stringify(expected)!==JSON.stringify(actual)};
   });
   assert(rows.some(r=>!r.differs));
   return {...p,reference:'libnoname/noname@'+revision+' '+rule.reference,explain:rule.explain,rows};
 });
}
if(import.meta.main)for(const p of referenceFour())console.log(p.index,p.rows.length,
 p.rows.filter(r=>r.differs).length,p.rows.filter(r=>JSON.stringify(r.originalExpected)!==JSON.stringify(r.expected)).length);
