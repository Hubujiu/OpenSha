import {make,request,send} from './plans.mjs';
import {loadAnswers,second} from './review.mjs';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';

export function plans(dir){
 const batches=make(dir),first=loadAnswers(dir,batches.map(request));
 const bodies=[...second(dir,batches,first.map),...second(dir,batches,first.map,true)];
 const review=loadAnswers(dir,bodies);
 const fixes=[];
 for(const b of bodies){
  const x=JSON.parse(b.input);
  x.batch=x.batch.filter(r=>{
   const a=review.map.get('s'+r.id);
   return (a.group==='ok')!==!a.gap.trim();
  });
  if(!x.batch.length)continue;
  const fix=structuredClone(b);
  for(const r of x.batch)r.previous=review.map.get('s'+r.id);
  fix.input=JSON.stringify(x);
  fix.instructions+='前次group与gap互相矛盾，请按源码重新独立判断。若确有缺口，必须同时填写对应分句的?、缺口分类和具体中文缺口，若无缺口同时去掉?及gap并选ok。';
  const schema=fix.text.format.schema;
  schema.required=x.batch.map(r=>'s'+r.id);
  schema.properties=Object.fromEntries(schema.required.map(k=>[k,schema.properties[k]]));
  fixes.push(fix);
 }
 return {first,review,fixes,batches};
}
if(import.meta.main){
 const dir=resolve(process.argv[2]);
 assert(!(dir+'/').startsWith(fileURLToPath(new URL('../../../',import.meta.url))));
 await send(dir,plans(dir).fixes,2);
}
