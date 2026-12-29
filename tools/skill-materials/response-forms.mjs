import assert from 'node:assert/strict';
import {compileEvents} from '../../engine/skill-dsl/events.ts';
import {compileQueries} from '../../engine/skill-dsl/queries.ts';

// A source receipt chooses one of these complete forms. Do not extend a
// selection to another edition merely because its title or trigger matches.
function event(form,base,title){
  const perPoint=form==='takePerPoint';
  if(form==='takeAfterDamage'||perPoint){
    const selection=['zone','source','obtain',false];
    const accept=[['take','source','selected','obtain']];
    if(title)accept.unshift(['announce','base']);
    return {...base,point:'injured',when:['livingSource'],...(title?{title}:{}),
      ...(perPoint?{repeat:'point'}:{}),body:[['choose','owner','',selection,'放弃',accept,[]]]};
  }
}

function query(form,base,title){
  if(form==='replaceWithHand'||form==='replaceWithOwned'){
    const zone=form==='replaceWithHand'?['hand']:['hand','equipment'];
    return [{...base,point:'retrial',when:{zone},value:'discard',...(title?{announce:title}:{})}];
  }
}

export function responseForm(form,ids,versionKey,key,title){
  const base={id:ids?.[0],versionKey,key};
  const data=event(form,base,title);
  if(data){
    const compiled=compileEvents([data]);
    return {key,program:{kind:'event',data},compiled};
  }
  const clauses=query(form,base,title);
  if(!clauses)return;
  const compiled=compileQueries(clauses);
  assert.deepEqual(compiled.map(p=>p.id),ids,'Unreviewed query count or order');
  const programs=clauses.map(data=>({kind:'query',data}));
  return {key,program:programs.length===1?programs[0]:programs,compiled};
}
