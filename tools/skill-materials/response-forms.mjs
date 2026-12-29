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

function query(form,base,title,ids){
  const view=(filter,value,id=base.id)=>({...base,id,point:'viewAs',
    when:{zone:['hand','storage','equipment'],...filter},value,...(title?{announce:title}:{})});
  if(form==='redAttack')return [view({color:['red']},'杀')];
  if(form==='blackDiscardTrick')return [view({color:['black']},'过河拆桥')];
  // Keep both conversions in the same slot. The first matches the printed
  // dodge face, the second the whole attack family including elemental cards.
  if(form==='swapAttackEvade')return [view({face:['闪']},'杀'),view({shape:['attack']},'闪',ids[1])];
  if(form==='trickRange')return [{...base,point:'unlimitedRange',when:{shape:['trick']},value:'yes'}];
  if(form==='doubleResponse')return [{...base,point:'responseCount',when:{request:['evade','duel']},value:'2'}];
  if(form==='alliedPeach')return [{...base,point:'recoveryBonus',
    when:{lord:['yes'],other:['yes'],faction:['吴']},value:'1'}];
  if(form==='noAttackSkip')return [{...base,point:'skipPhase',
    when:{phase:['discard'],attacked:['no']},value:'yes'}];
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
  const clauses=query(form,base,title,ids);
  if(!clauses)return;
  const compiled=compileQueries(clauses);
  assert.deepEqual(compiled.map(p=>p.id),ids,'Unreviewed query count or order');
  const programs=clauses.map(data=>({kind:'query',data}));
  return {key,program:programs.length===1?programs[0]:programs,compiled};
}
