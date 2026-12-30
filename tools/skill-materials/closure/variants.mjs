import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {plans} from './refine.mjs';
import {settle} from './settle.mjs';
import {loadAnswers} from './review.mjs';
import {send} from './plans.mjs';
import {read} from '../coverage-input.mjs';
export function variants(dir){
 const {first,review,fixes,batches}=plans(dir);
 const fixed=loadAnswers(dir,fixes);
 const bodies=settle(dir,batches,first.map,review.map),template=bodies[0];
 const final=loadAnswers(dir,bodies);
 const {rows}=read(resolve(dir,'facts.json')),refs=read(resolve(dir,'reference.json'));
 const jobs=[];
 for(const r of rows){
  const k='s'+r.i,a=fixed.map.get(k)??review.map.get(k);
  const questions=r.groups.filter(id=>final.map.get(id).class==='source');
  if(a.group!=='source'&&!questions.length)continue;
  const prev=batches.flat().find(x=>x.id===r.i);
  const names=new Set([r.name,...r.clauses.join('').matchAll(/〖([^〗]+)〗|【([^】]+)】/gu)].map(m=>typeof m==='string'?m:(m[1]??m[2]).split('/')[0]));
  if(questions.some(id=>id.startsWith('A41v')))names.add('挟征');
  const options=refs.filter(s=>names.has(s.name)||s.owners.includes(r.owner)&&(!r.ref||r.name===s.name)).sort((a,b)=>Number(b.name===r.name)-Number(a.name===r.name)).slice(0,10);
  const b=settleTemplate();
  const s=b.text.format.schema;
  const properties={selected:{type:'array',items:{type:'string'}},gap:{type:'string'},group:{type:'string',enum:Object.keys(labels)}};
  r.clauses.forEach((_,i)=>properties['c'+i]={type:'string'});
  for(const id of questions)properties[id]={$ref:'#/$defs/item'};
  s.properties={[k]:{type:'object',properties,required:Object.keys(properties),additionalProperties:false}};
  s.required=[k];
  b.input=JSON.stringify({skill:prev.skill,clauses:r.clauses,prior:a,questions:Object.fromEntries(questions.map(id=>[id,prev.questions[id][0]])),
   options:options.map(o=>[o.key,o.name,o.owners,o.info,o.code])});
  if([268,1133].includes(r.i))b.instructions+='每个分句必须填写编号，禁止空串，纯标点写join。若参考实现缺失原文要求的独立行为，使用?并记录缺口，不得略过。';
  jobs.push(b);
 }
 function settleTemplate(){
  return {model:'gpt-6.3-astra',store:false,reasoning:{effort:'medium'},instructions:template.instructions+
  '\n前次因版本不明未能裁决。本次有多个 noname 实现和关联技能。若材料有歧义，按最接近的同武将技能实际实现定解，版本措辞有冲突以源码为准，禁止同名换人。selected列出实际采用的options键（含依赖）。每个c分句只给空格分隔的编号串，缺能力用?。整技group选择首要缺口，gap简述具体障碍，无缺口group=ok且gap为空。单项争议依旧按各自claim单独给判定。'+JSON.stringify(labels),max_output_tokens:5000,
  text:{format:{type:'json_schema',name:'resolve',strict:true,schema:{$defs:template.text.format.schema.$defs,type:'object',additionalProperties:false}}}};
 }
 return {jobs,first,review,fixed,final};
}
import {gaps} from './review.mjs';
const labels={ok:'完整候选',...gaps};
if(import.meta.main){
 const dir=resolve(process.argv[2]);
 assert(!(dir+'/').startsWith(fileURLToPath(new URL('../../../',import.meta.url))));
 await send(dir,variants(dir).jobs,14);
}
