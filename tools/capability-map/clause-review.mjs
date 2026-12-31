import {reviseSuggestions} from './clause-facts.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {digest} from './build.mjs';
import {distinct,index} from './shared.mjs';

const concerns=['时机','对象','条件','数量计算','次数或消耗','区域或移动','选择或顺序',
  '持续或失效','状态或历史','模式或身份','缺对应动作','证据不足','仅触发或条件'];
const snapshot=()=>readFileSync(new URL('./clause-reviews.jsonl',import.meta.url),'utf8')
  .trimEnd().split('\n').map(line=>JSON.parse(line));

export function reviewInput(source,contracts){
  return digest([source.id,source.revision,source.ruleFingerprint,source.types,source.clauseCount,
    source.clauses,contracts]);
}

export function contractIndex(operations,demands){
  const ops=index(operations,o=>o.id,'operation');
  return index(demands.map(d=>({tag:d.tag,contracts:d.capabilities.map(id=>[id,ops.get(id).boundary])})),
    d=>d.tag,'demand');
}

export function clauseInputs(r,contracts){
  return r.clauses.flatMap(c=>c.position===0?[]:(c.atom??[]).map(tag=>contracts.get(tag)));
}

// Do not infer the direction of a payment or the lifetime of a limit from
// the broad demand tag. Require independent clause evidence when available.
function supported(id,c,types){
  const has=(field,...values)=>values.some(v=>c[field]?.includes(v));
  switch(id){
    case 'choice.request':return has('choice','accept');
    case 'choice.offer':return has('choice','branch');
    case 'choice.cards':return has('choice','select')&&has('target','card');
    case 'choice.targets':return has('choice','select')&&has('target','other','player','many','opponent');
    case 'cost.discardFromHand':return has('state','hand')&&has('cost','discard');
    case 'cost.discard':return has('cost','discard')&&!has('target','other');
    case 'cost.give':return has('cost','give');
    case 'card.sample':return has('choice','random')&&has('state','hand');
    case 'card.move':return has('state','hand')||has('cost','give');
    case 'card.moveSet':return has('state','discard');
    case 'use.declareHand':return has('state','hand');
    case 'use.virtualUse':return has('condition','noMaterial')||has('atom','card.viewAs');
    case 'usage.reserveRound':return has('timing','round')||has('trigger','round');
    case 'limit.usageFlag':return has('timing','phase')||has('trigger','play');
    case 'limit.spendLimit':return types.includes('限定技')||has('timing','game');
    case 'health.max':return has('cost','loseCap');
    case 'health.raiseCap':return !has('cost','loseCap');
    case 'health.damage':return !has('trigger','damageReceived','damageDealt');
    case 'health.recover':case 'health.lose':return !has('trigger','health')||!has('timing','after','during');
    case 'damage.assignDamage':return has('atom','card.draw')&&!has('trigger','damageReceived','damageDealt');
    case 'distance.paidRadius':return has('cost','discard','give');
    case 'history.creditMeter':case 'history.debitMeter':return has('state','resource');
    case 'skills.grantAndRevoke':return has('atom','skill.acquire')&&has('atom','skill.disable');
    default:return true;
  }
}

// This is a material-only opinion. Never add its atoms to executableRules,
// or turn an example from a different version into a program binding.
export function clauseReviews(materials,operations,data=snapshot()){
  const [header,...records]=data;
  assert.equal(header.model,'gpt-4.1-2025-04-14');
  assert.equal(header.schema,1);
  const byId=index(records,row=>row.id,'clause review');
  const contracts=contractIndex(operations,materials.demands);
  const result=new Map();
  for(const r of materials.rows){
    if(r.missing)continue;
    const row=byId.get(r.id);
    assert(row&&row.input===reviewInput(r,clauseInputs(r,contracts)),'Stale clause review '+r.id);
    assert.equal(row.basis,'revision','Missing revision evidence '+r.id);
    assert.equal(row.clauses.length,r.clauseCount-1,r.id);
    const positions=index(r.clauses,c=>c.position,'clause position');
    const parts=row.clauses.map((values,i)=>{
      const position=i+1,tags=positions.get(position)?.atom??[];
      assert(Array.isArray(values)&&values.length&&new Set(values).size===values.length,r.id);
      const suggested=[],review=[],withheld=[];
      for(const item of values){
        if(typeof item==='string'){
          assert(tags.some(t=>contracts.get(t).contracts.some(([id])=>item===id)),
            'Unwitnessed operation '+item+' on '+r.id+'#'+position);
          (supported(item,positions.get(position),r.types)?suggested:withheld).push(item);
        }else{
          assert(Number.isInteger(item)&&item>=-14&&item<0,'Invalid review code '+r.id);
          if(item!==-14)review.push(concerns[-1-item]);
        }
      }
      reviseSuggestions(r,position,suggested,withheld);
      const unmapped=tags.filter(t=>!contracts.get(t).contracts.some(([id])=>suggested.includes(id)));
      if(!suggested.length&&!review.length)review.push('证据不足');
      return {position,suggested,unmapped,review,...(withheld.length?{withheld}:{})};
    });
    result.set(r.id,{basis:row.basis,parts});
  }
  assert.equal(result.size,byId.size,'Foreign reviews');
  const groups=Object.groupBy(materials.rows.filter(r=>!r.missing),r=>r.ruleFingerprint);
  for(const group of Object.values(groups)){
    const reviews=group.map(r=>result.get(r.id));
    const comparable=Object.groupBy(group,r=>digest([r.types,r.clauses]));
    for(const same of Object.values(comparable)){
      const signatures=same.map(r=>JSON.stringify(result.get(r.id).parts.map(p=>distinct(p.suggested))));
      assert.equal(new Set(signatures).size,1,'Inconsistent candidates on identical inputs '+same[0].id);
    }
    const alternatives=distinct(reviews.map(r=>JSON.stringify(r.parts.map(p=>distinct(p.suggested)))));
    if(alternatives.length>1)for(const r of reviews)r.conflictingText=true;
  }
  return result;
}

// The source-expression audit has already checked the fingerprint and
// operands. Preserve operands and direction, not just the operation name.
export function expressionPlan(e,programs){
  if(!e)return;
  let required;
  switch(e.family){
    case 'convert':case 'swap':required=['card.viewAs'];break;
    case 'retrial':required=['judgement.replace'];break;
    case 'recruit':required=['response.recruit'];break;
    case 'gain':
      required=[...(e.after==='point'?['flow.perPoint']:[]),
        e.from==='source'?'card.take':'card.claim',...(e.draw?['card.draw']:[])];
      break;
    case 'draw':required=[e.at==='drawBonus'?'rule.modify':'card.draw'];break;
    case 'distance':
      required=[programs.some(r=>r.atoms.some(a=>a.atom==='range.credit'))?'range.credit':'rule.modify'];
      break;
    default:throw Error('Unmapped source expression '+e.family);
  }
  const links=required.map(atom=>({atom,ruleIds:programs.filter(r=>r.atoms.some(a=>a.atom===atom)).map(r=>r.id)}));
  assert(!programs.length||links.every(l=>l.ruleIds.length),'Expression and program disagree '+JSON.stringify(e));
  return {operands:e,links};
}

// A whole-rule reading can identify a component missed by the clause
// vocabulary. It never creates an installed binding or a new instruction.
export function componentReviews(versions,operations){
  const rows=readFileSync(new URL('./manual-components.jsonl',import.meta.url),'utf8')
    .trimEnd().split('\n').map(line=>JSON.parse(line));
  const pending=index(versions.filter(v=>v.review&&!v.rules.length&&!v.expression),v=>v.id,'whole-rule review');
  const byText=index(rows,r=>r.fingerprint,'reviewed fingerprint');
  for(const r of byText.values()){
    assert(r.boundary.trim()&&r.versions.length&&r.components.length===new Set(r.components).size,r.fingerprint);
    for(const a of r.components)assert(operations.has(a),'Unknown component '+a);
    for(const id of r.versions){
      const v=pending.get(id);
      assert(v&&v.ruleFingerprint===r.fingerprint,'Stale whole-rule review '+id);
      v.wholeRule={components:r.components,boundary:r.boundary};
      pending.delete(id);
    }
  }
  for(const v of pending.values())assert(v.review.parts.some(p=>p.suggested.length),'Missing whole-rule review '+v.id);
  return rows;
}
