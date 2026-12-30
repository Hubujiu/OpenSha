import assert from 'node:assert/strict';
import {hash} from '../coverage-input.mjs';
import {ids,api,ready} from './links.mjs';
import {firstRows,checked,challenge,syntax} from './challenge.mjs';
const standard=s=>s.normalize('NFC').replace(/[\s\uFE0F]/gu,'');
export function reviews(records,dir){
 const receipts=[],second=new Map();
 for(const [batches,worker] of [[ready,api],[checked,challenge]]){
   for(const b of batches(records,dir)){
     const hit=worker.cached(dir,b);assert(hit,'Missing assessment '+b[0].id);
     receipts.push([hit.policy,hit.input,hit.digest]);
     if(worker===challenge)for(const r of b){
       const a=hit.answer['s'+r.id],allowed=[...Object.keys(r.alternatives),...syntax];
       second.set(r.id,{...a,invalid:a.via.filter(o=>!allowed.includes(o))});
     }
   }
 }
 const rows=firstRows(records,dir).map(r=>{
   const s=second.get(r.id);
   const quote=q=>standard(q).length>=2&&standard(r.text).includes(standard(q));
   const first=r.first,flags=[];
   if(!quote(first.quote))flags.push('首轮摘录不匹配');
   if(!quote(s.quote))flags.push('复核摘录不匹配');
   if(first.ops.some(o=>!ids.includes(o)&&!syntax.includes(o)))flags.push('首轮有未登记名');
   if(s.invalid.length||s.result==='existing'&&!s.via.length)flags.push('替代路径待查');
   if(({gap:'need',reuse:'existing',absent:'absent',open:'unknown'})[first.verdict]!==s.result)flags.push('判断分歧');
   if(s.result==='unknown'||first.verdict==='open')flags.push('依赖未定');
   return {...r,second:s,flags,exactQuotes:[quote(first.quote),quote(s.quote)]};
 });
 return {rows,digest:hash(receipts),receipts};
}
