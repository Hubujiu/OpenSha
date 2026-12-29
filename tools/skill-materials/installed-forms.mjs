import assert from 'node:assert/strict';
import {compileHistory} from '../../engine/skill-dsl/history.ts';
import {compileSkillLibrary} from '../../engine/skill-dsl/library.ts';

// These forms have only been reviewed for already installed profiles. Each
// program is generated from a pinned source, then independently compiled
// and compared with all installed clauses of that exact skill.
function history(form,ids,versionKey,key,title,source){
  const base={id:ids.at(-1),versionKey,key,title,scope:'play'};
  if(form==='drawAtUseThreshold'){
    const data={...base,listen:'published',shape:'any',responses:['counter','evade'],branch:'draw',
      body:[['atClose','hp',['draw',2]]]};
    return {key,program:{kind:'history',data},compiled:compileHistory([data])};
  }
  if(form==='orderedAttackUses'){
    // Range is queried on each effective face. The allowance and the
    // committed-use record are shared across all three faces and targets.
    const bindTo={skill:{name:key}},order={layer:0,priority:0,later:false},self={isActor:{who:'owner'}};
    const rule={bindTo,order,body:'skip'};
    const rules=['杀','火杀','雷杀'].map((name,i)=>({...rule,id:ids[i],point:'@targetInRange',
      requireAll:[self,{isCard:{name}}],replace:{fix:{n:1}}}));
    rules.push({...rule,id:ids[3],point:'@cardUsable',requireAll:[self],replace:{add:{n:1}}});
    const library={versionKey,runtimeName:versionKey,skills:[{key,title,
      source:{url:source.revisionUrl,revision:source.revisionId},rules}]};
    const data={...base,listen:'commit',shape:'slash',responses:[],branch:'base',
      body:[['onCount',1,['denyResponse']],['onCount',2,['addUseDamage',1]]]};
    const compiled=compileSkillLibrary(JSON.stringify({version:2,heroes:[library]}));
    return {key,program:[{kind:'library',data:library},{kind:'history',data}],
      compiled:[...compiled.pack.rules,...compileHistory([data])]};
  }
}

export function installedForm(form,ids,versionKey,key,title,source){
  if(!ids)return;
  const result=history(form,ids,versionKey,key,title,source);
  if(!result)return;
  assert.deepEqual(result.compiled.map(p=>p.id),ids,'Wrong installed review program order');
  return result;
}
