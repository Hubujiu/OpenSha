// Re-read omitted actions in isolation. Keep the entire rule as context.
import {hash} from './coverage-input.mjs';
import {batches,cached,validate,processor,policy,schema,instructions} from './coverage-api.mjs';
const prompt=instructions+'\n这是漏解复核。每项只解析clauses中唯一一句，context是全部原文，position是原分句序号。结合上下文说明该句，不重复其他句。即使只是限制、触发条件、选项、注释或断句残片，也必须在action用一句话明确其意义或说明不确定的原因，禁止空白。';
export const repairPolicy=hash([policy,prompt]);
function requests(batch,raw){
 const requests=[];
 for(const [i,r] of validate(batch,raw.answer).entries()){
   const context=batch[i].clauses;
   for(const s of r.steps)if(!s.action.trim()){
     requests.push({...batch[i],id:r.id*1000+s.clause,context,position:s.clause,clauses:[context[s.clause-1]]});
   }
 }
 return requests;
}
function prepare(records,dir){
 return batches(records).flatMap(batch=>{
   const one=cached(dir,batch);
   if(!one)return [];
   const repair=requests(batch,one);
   return repair.length?[repair]:[];
 });
}
function check(batch,answer){
 const rows=validate(batch,answer);
 if(rows.some(r=>!r.steps[0].action.trim()))throw Error('Empty action');
 return rows;
}
function repairSchema(batch){
 const s=structuredClone(schema(batch));
 s.$defs.step.properties.action={type:'string',minLength:1};
 return s;
}
export const repair=processor({policy:repairPolicy,schema:repairSchema,instructions:prompt,prepare,validate:check});
export function combined(dir,batch){
 const initial=cached(dir,batch);
 if(!initial)return;
 const extra=requests(batch,initial);
 if(!extra.length)return initial;
 const patch=repair.cached(dir,extra);
 if(!patch)return;
 const answer={...initial.answer};
 for(const {id,position} of extra)answer['s'+Math.floor(id/1000)+'_c'+position]=patch.answer['s'+id+'_c1'];
 validate(batch,answer);
 return {...initial,answer,digest:hash(answer),repair:patch.digest};
}
if(import.meta.main)await repair.run();
