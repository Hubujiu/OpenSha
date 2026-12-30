import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {parseSkills} from './parse.mjs';
import {unlinkedPage} from './unlinked.mjs';
export const hash=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex');
export const read=p=>JSON.parse(readFileSync(p,'utf8'));
export const data=name=>read(new URL('../../content/skill-materials/'+name+'.json',import.meta.url));
export function inputs(dir){
  const skills=data('skills'),rows=[...skills,...data('unlinked')];
  const byName=new Map();
  for(const g of data('generals'))for(const n of [g.name,g.source.title])byName.set(n,g);
  const owners=new Set(byName.keys()),texts=new Map(),errors=[];
  for(const rev of new Set(rows.map(r=>r.source.revisionId))){
    const path=resolve(dir,'pages',rev+'.json');
    if(!existsSync(path))continue;
    const page=read(path),note=(r,t)=>texts.set(rev+':'+r.ruleFingerprint,t);
    try{
      if(page.revisions[0].revid!==rev)throw Error('revision mismatch');
      if(!unlinkedPage(page,owners,note))parseSkills(page,byName,note,new Set(),skills);
    }catch(e){errors.push([rev,e.message.slice(0,85)]);}
  }
  const records=rows.map((row,index)=>{
    const text=texts.get(row.source.revisionId+':'+row.ruleFingerprint);
    if(text&&hash(text)!==row.ruleFingerprint)throw Error('Source changed');
    return {index,row,text};
  });
  return {records,errors};
}
if(import.meta.main){
 const {records,errors}=inputs(process.argv[2]);
 console.log(records.filter(x=>x.text).length,errors.length,errors.slice(0,4));
}
