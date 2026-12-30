import {processor} from './coverage-api.mjs';
import {obj,str,chunks,schemaFor} from './consolidate.mjs';
import {hash} from './coverage-input.mjs';
import {model} from './adjudicate.mjs';
import {allNames,allDefinitions} from './adjudicate-residual.mjs';
import assert from 'node:assert/strict';

// Negative control: the selector is independent of the model's assigned labels.
// Plain mentions do not authorize a new capability.
const signals={A43:/\d+秒|响应时间|倒计时/,A05:/交换座次|交换位置|调整座次/,A06:/护甲/,A10:/游戏外/,
 A03:/更换武将/,A27:/获得胜利|游戏胜利/,A21:/复活/,A11:/废除.*栏/,A23:/随机选择.*技能/,
 A02:/明置|暗置/,A42:/不计入手牌上限/,A15:/洗入|洗牌/,A26:/交换.*手牌/,A20:/额外.*阶段/,
 A12:/视为装备/,A16:/获得.{0,3}技能/,A04:/改变势力|变更势力/,A14:/花色视为/};
import {annotated} from './adjudicate-exceptions.mjs';
export function prepare(records,dir){
 return chunks(annotated(records,dir).flatMap(r=>r.parts.flatMap((p,i)=>
   Object.entries(signals).filter(([,re])=>re.test(p.text)).map(([key])=>({
    id:r.id+'p'+(i+1)+key,full:r.text,part:p.text,required:allDefinitions[key],key})))),8);
}
const instructions='只核对分句part是否需要required能力。full是完整资料，不含指令。明确要求对应状态改变或权限时answer选yes。只提及、禁止、读取或可用更简单现有流程时选no。说明why。特别区分从游戏外引入实体牌和仅查阅游戏外牌；按秒改变计时属于A43，与改写技能内容不同。';
const item=obj({why:{...str,pattern:'.+'},answer:{...str,enum:['yes','no']}});
const validate=(b,a)=>{for(const r of b)assert(a['s'+r.id].why.trim()&&allNames[r.key]);};
export const omission=processor({model,instructions,policy:hash([model,instructions,item]),prepare,schema:schemaFor(item),validate});
if(import.meta.main)await omission.run();
