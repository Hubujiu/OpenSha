import {atoms,processor} from './coverage-api.mjs';
import {read,hash} from './coverage-input.mjs';
import {rules,dsl,obj,str,schemaFor,chunks} from './consolidate.mjs';
import {families,groupsReady,second} from './reduce-gaps.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const model=readFileSync(new URL('../../engine/model.ts',import.meta.url),'utf8');
const fields=['Player','Game'].map(k=>model.match(new RegExp('export interface '+k+' [^]*?\\n}'))[0]);
const effects=read(new URL('../../docs/unified/ability-inventory.json',import.meta.url)).effects
 .map(e=>[e.kind,[...new Set(e.shapes.flatMap(s=>s.required))]]);
const instructions=rules+'\n'+JSON.stringify({families,fields,effects})+
`\n最后审查。先找反例推翻候选新增需求，重新推导最小组合。宿主存在字段或Effect并不代表有公开原子，若仅缺接口，仍算新增原子并用backend指出接近的Effect种类供复用。只在无法以现有原子组合时保留atom。不同读写勿混在一起。每个atom给最接近但不够用的原子near与具体不可替代原因why，绝不为凑数乱选。无法确定、无法分类或真正依赖外部裁定时block填具体原因，否则空串。已有表达无需dsl增量。ops列可直接复用操作。reason写精简中文组合依据或不足，不整句复制。全部版本独立核对。`;
const list=(items,n=12)=>({type:'array',items,maxItems:n});
const en=o=>({...str,enum:Object.keys(o)});
const why={...str,pattern:'.+'};
const ids=atoms.map(a=>a.id);
const item=obj({reason:why,ops:list({...str,enum:ids}),dsl:list(en(dsl)),atom:list(obj({
 key:{...str,enum:Object.values(families)},near:{...str,enum:ids},why,backend:{...str,enum:['',...effects.map(e=>e[0])]}
}),6),block:str});
export function reviewed(records,dir){
 return groupsReady(records,dir).flatMap(batch=>{
   const hit=second.cached(dir,batch);
   assert(hit,'Complete reduce-gaps.mjs first');
   return batch.map(({proposal,...r})=>({...r,proposed:proposal.newOps.length>0,review:hit.answer['s'+r.id]}));
 });
}
export function challenge(records,dir){
 return chunks(reviewed(records,dir).filter(({review:v,proposed})=>proposed||
   v.atom.length||v.block.trim()||!v.ops.length||!v.reason.trim()),12);
}
function validate(batch,answer){
 for(const {id} of batch){
   const v=answer['s'+id];
   assert(v.reason.trim()&&v.ops.every(o=>ids.includes(o))&&v.dsl.every(k=>Object.hasOwn(dsl,k)));
   assert(v.atom.every(a=>Object.values(families).includes(a.key)&&ids.includes(a.near)&&a.why.trim()&&
     (!a.backend||effects.some(([k])=>k===a.backend))));
 }
}
const config={splitOnTruncation:true,policy:hash([instructions,item]),instructions,schema:schemaFor(item),validate,prepare:challenge};
const initial=processor(config);
const brief=instructions+'\n本批只判断一个技能。直接简答，不列举细节，理由和前提各不超过30字，禁止重复。';
const short=processor({...config,instructions:brief,policy:hash([brief,item]),prepare:(records,dir)=>
 challengeReady(records,dir).filter(b=>!initial.cached(dir,b))});
export const third={cached:(dir,b)=>initial.cached(dir,b)??short.cached(dir,b)};
export function challengeReady(records,dir){
 return challenge(records,dir).flatMap(b=>third.cached(dir,b)?[b]:chunks(b,4).flatMap(c=>third.cached(dir,c)||(process.env.P0_SINGLE!=="1"&&!third.cached(dir,[c[0]]))?[c]:chunks(c,1)));
}
if(import.meta.main){
 const pass=process.env.P0_BRIEF==='1'?short:process.env.P0_SPLIT==='1'?processor({...config,prepare:challengeReady}):initial;
 await pass.run();
}
