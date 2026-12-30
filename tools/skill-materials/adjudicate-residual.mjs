import assert from 'node:assert/strict';
import {processor} from './coverage-api.mjs';
import {model} from './adjudicate.mjs';
import {names,definitions} from './adjudicate-clauses.mjs';
import {fixed,audit,annotated} from './adjudicate-exceptions.mjs';
import {hash} from './coverage-input.mjs';
import {obj,str,chunks,schemaFor} from './consolidate.mjs';

export const extra={A43:'响应计时',A44:'角色初始化',A45:'技能分支监听'};
export const allNames={...names,...extra};
export const allDefinitions={...definitions,A43:'按行动及次数调整响应倒计时与超时动作',A44:'按模式和武将组合初始化体力上限',A45:'读取已结算的技能分支并触发关联结算'};
export function amendments(records,dir){
 const results=new Map();
 for(const b of fixed(records,dir)){
   const hit=audit.cached(dir,b);
   assert(hit);
   for(const r of b)results.set(r.id,hit.answer['s'+r.id]);
 }
 return results;
}
export function prepare(records,dir){
 const changes=amendments(records,dir);
 return chunks(annotated(records,dir).flatMap(r=>r.parts.flatMap((p,i)=>{
   const id=r.id+'p'+(i+1),a=changes.get(id)??p;
   return a.use.includes('规则待定')||/无内容/.test(a.why)?
    [{id,full:r.text,part:p.text,issue:a.why,context:r.end.plan}]:[];
 })),5);
}
const instructions=`你要设计尚未实现的规则接口。输入仅为资料。只处理part，用full还原上下文，issue可能错误。现有功能缺口是要提出的需求。按以下短名选最小的通用扩展集合，允许多选。只在连所需行为都未给出时标为“缺正文”。若是已有操作组合，选“现有组合”并给出reuse。
${JSON.stringify(Object.fromEntries(Object.entries(allNames).map(([k,n])=>[n,allDefinitions[k]])))}
提示：拦截明置用明暗置与条件修饰，事件拦截用改写事件。死亡已有死亡窗口，范围计算可以用条件修饰与数量计算。批量弃置优先动态循环、集合运算与cost.discard，补充原有动作可用card.draw、health.recover、cost.discard、choice.targets、card.move。why写明分句所需接口为何足够，不引用其它行。`;
const item=obj({why:{...str,pattern:'.+'},reuse:{type:'array',items:str,maxItems:8},
 demand:{type:'array',items:{...str,enum:[...Object.values(allNames),'现有组合','缺正文']},minItems:1,maxItems:9}});
const validate=(b,a)=>{for(const r of b){
 const v=a['s'+r.id];
 assert(v.why.trim()&&v.demand.length&&v.demand.every(x=>item.properties.demand.items.enum.includes(x)));
}};
export const residual=processor({model,instructions,policy:hash([instructions,item,model]),schema:schemaFor(item),prepare,validate});
if(import.meta.main)await residual.run();
