import assert from 'node:assert/strict';
import {phases,ruleTimings} from '../../engine/generated.ts';
import {distinct,exact,tags} from './shared.mjs';

// Secondary literal fields refine a shape. They don't replace its main
// name, stage or structural discriminator. In particular, paying for 极略
// does not transfer the named base skill to its bearer.
const same=(values,verbs)=>Object.fromEntries(values.map(v=>[v,verbs]));
const nature=same(['normal','fire','thunder'],'damage');
const parameters={
  'ability.skill':same(['驱虎','制霸','天义','烈刃'],'compare'),
  'applyDamage.after':{redirect:'transfer',enhance:'damageMod',prevent:'prevent',replace:'replace'},
  'attack.nature':nature,
  'authority.mode':{draw:'draw',damage:'damage'},
  'challenge.result':{win:'compare',loss:'compare',tie:'compare',paid:'pay'},
  'damage.nature':nature,
  'endurance.skill':{鬼才:'retrial',放逐:'flip draw',集智:'draw',制衡:'discard draw',完杀:'permit rescue',连破:'extraTurn'},
  'field.choice':{heal:'heal',draw:'draw'},
  'phase.phase':same(phases,'phase'),
  'phaseBody.phase':same(phases,'phase'),
  'phaseHooks.point':{opening:'phase window',closing:'phase window'},
  'programStep.answer':same(['♠','♣','♥','♦'],'face'),
  'progress.choice':{draw:'draw',healed:'target draw',self:'draw',pass:'option'},
  'reaction.family':same(['basic','equipment','trick'],'permit face'),
  'skip.phase':same(phases,'skipPhase'),
  'slots.slot':same(['armor','defensive','offensive','treasure','weapon'],'slot'),
  'time.point':same(ruleTimings,'window'),
  'tribute.first':same(['手牌区','判定区','装备区'],'take'),
};

function owners(kind,value,shape,skills){
  if(kind==='ability')return [value];
  if(kind==='endurance')return [value==='连破'?'连破':'极略'];
  if(kind==='progress'){
    return skills.filter(s=>s.executableRules.some(r=>
      (r.id===1400001&&value!=='draw')||(r.id===1400002&&r.requiresSpent&&['draw','pass'].includes(value)))).map(s=>s.key);
  }
  return distinct(shape.branches.flatMap(b=>b.skills));
}

export function bindParameters(effects,skills){
  const seen=new Set();
  for(const e of effects)for(const shape of e.shapes){
    const fields=Object.keys(shape.literalFields).filter(k=>!['name','stage','kind'].includes(k)&&
      !(k==='skill'&&e.kind==='matching'));
    const params=fields.flatMap(field=>shape.literalFields[field].map(value=>{
      const ref=e.kind+'.'+field,name=ref+'.'+value,verbs=parameters[ref]?.[value];
      assert(verbs,'Unclassified parameter '+name);
      seen.add(name);
      const keys=owners(e.kind,value,shape,skills);
      for(const k of keys)assert(e.contextSkills.includes(k),'Unknown parameter binding '+name+' '+k);
      return {field,value,concepts:tags(verbs,name),skills:keys};
    }));
    if(params.length){
      shape.parameters=params;
      shape.concepts=distinct([...shape.concepts,...params.flatMap(p=>p.concepts)]);
      e.concepts=distinct([...e.concepts,...shape.concepts]);
    }
  }
  exact(seen,Object.entries(parameters).flatMap(([name,rows])=>Object.keys(rows).map(v=>name+'.'+v)),'Literal parameters');
}
