// Offline verification only. Never execute the page or follow asset links.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {plain} from '../skill-materials/parse.mjs';
import {indexFor} from '../skill-materials/evidence.mjs';

const sha=text=>createHash('sha256').update(text).digest('hex');

export function compareMirror(html,sources){
  const marker='const data=',start=html.indexOf(marker),end=html.indexOf(', colors=',start);
  assert(start>=0&&end>start,'Unsupported atlas page');
  const generals=JSON.parse(html.slice(start+marker.length,end));
  const matches=new Map();
  let descriptions=0;
  for(const general of generals)for(const skill of general.技){
    for(const [field,value] of Object.entries(skill)){
      if(!field.endsWith('技能描述')||typeof value!=='string')continue;
      descriptions++;
      // Some styles leave a single apostrophe. Neither normalization
      // qualifies a match until both the digest and clause index agree.
      for(const text of new Set([value,plain(value),plain(value.replaceAll("'",""))])){
        const key=sha(text);
        if(!matches.has(key))matches.set(key,{text,owners:new Set()});
        matches.get(key).owners.add(JSON.stringify([general.名,skill.技能名]));
      }
    }
  }
  const versions=[];
  for(const source of sources){
    const match=matches.get(source.ruleFingerprint);
    if(!match)continue;
    assert.deepEqual(indexFor(match.text,source.types),source.index,source.id);
    versions.push({id:source.id,named:match.owners.has(JSON.stringify([source.generalName,source.name]))});
  }
  return {sha256:sha(html),generals:generals.length,descriptions,versions};
}

if(import.meta.main){
  const read=name=>JSON.parse(readFileSync(new URL('../../content/skill-materials/'+name+'.json',import.meta.url)));
  const {versions,...summary}=compareMirror(readFileSync(process.argv[2],'utf8'),[...read('skills'),...read('unlinked')]);
  console.log(JSON.stringify({...summary,matched:versions.length,named:versions.filter(v=>v.named).length}));
}
