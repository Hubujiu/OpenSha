import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {indexFor,candidates} from '../skill-materials/evidence.mjs';
import {index} from './shared.mjs';

// Offline reproduction from a private JSON object keyed by material ID,
// with normalized descriptions as values. Never emit the descriptions.
// node tools/capability-map/clause-facts.mjs <private.json> --check
// node tools/capability-map/clause-facts.mjs <private.json> > tools/capability-map/clause-facts.jsonl
const snapshot=new URL('./clause-facts.jsonl',import.meta.url);
const digest=text=>createHash('sha256').update(text).digest('hex');
const facts=['directHit','ownTurnFlag','rankLookup','inspectAndDiscardSuit'];

function detect(text){
  const evidence=[];
  // The original trigger detectors also match imperative damage. Require
  // an amount, an action boundary and no simulated, negated or retrospective use.
  const hits=/(?:造成|受到(?:[^，。；]{1,8}造成的)?)(?:等量|相应|同等|[一二三四五六七八九十0-9Xx]+)(?:点|的)?(?:属性|普通|火焰|火|雷电|雷|冰|冰冻|无属性)?伤害(?=$|[，。；（”]|并|或|然后)/gu;
  for(const hit of text.matchAll(hits)){
    const before=text.slice(0,hit.index).split(/[，。；：]/u).at(-1);
    if(!/(?:未|没有|不曾|防止|视为|是否|每当|当|若|如果)[^，。；]{0,18}$/u.test(before)){
      evidence.push('directHit');
      break;
    }
  }
  // mark.write is an owner Boolean cleared at the turn boundary. A
  // resource, another player's counter, or a quoted skill name is not one.
  if(/(?:你获得|你得到|你拥有|你添加).{0,12}标记/u.test(text)&&/本回合|回合结束/u.test(text)&&
    !/(?:数量|标记数|至多|累计|上限|[二三四五六七八九十2-9Xx](?:个|枚)|[0-9]{2,}(?:个|枚)|移去|消耗)/u.test(text))
    evidence.push('ownTurnFlag');
  // Require a rank-directed pile lookup, not a rank comparison on an
  // already revealed sample. Rank arithmetic remains a separate obligation.
  if(/牌堆/u.test(text)&&/点数/u.test(text)&&/(?:获得|取出|寻找|查找)/u.test(text)&&
    !/(?:展示|亮出|观看)牌堆顶/u.test(text))evidence.push('rankLookup');
  if(/观看|查看|检视/u.test(text)&&/手牌/u.test(text)&&/弃置|弃掉/u.test(text)&&
    /花色.{0,6}(?:所有|全部)|(?:所有|全部).{0,10}花色/u.test(text))evidence.push('inspectAndDiscardSuit');
  return evidence;
}

export function collectFacts(descriptions,sources){
  const byText=new Map();
  assert.equal(Object.keys(descriptions).length,sources.length,'Incomplete private input');
  for(const source of sources){
    const {id,ruleFingerprint,types}=source;
    const text=descriptions[id];
    assert(typeof text==='string'&&digest(text)===ruleFingerprint,'Source digest mismatch '+id);
    assert.deepEqual(indexFor(text,types),source.index,'Clause index mismatch '+id);
    if(!byText.has(ruleFingerprint)){
      const parts=candidates(text,types).clauses.slice(1).map(detect);
      byText.set(ruleFingerprint,{ruleFingerprint,parts});
    }
  }
  return [...byText.values()].map(row=>JSON.stringify(row)).join('\n')+'\n';
}

const guards=new Map([
  ['health.damage','directHit'],['mark.write','ownTurnFlag'],
  ['card.searchRank','rankLookup'],['choice.inspectSuit','inspectAndDiscardSuit'],
]);
let stored;
function lookup(source,position){
  if(!stored){
    const rows=readFileSync(snapshot,'utf8').trimEnd().split('\n').map(line=>JSON.parse(line));
    stored=index(rows,r=>r.ruleFingerprint,'source facts');
    for(const row of rows)for(const part of row.parts)
      assert(Array.isArray(part)&&part.every(k=>facts.includes(k))&&new Set(part).size===part.length,'Invalid clause facts');
  }
  const row=stored.get(source.ruleFingerprint);
  assert(row&&row.parts.length===source.clauseCount-1&&Number.isInteger(position)&&position>0&&
    position<=row.parts.length,'Stale source facts '+source.id+'#'+position);
  return row.parts[position-1];
}

// Only repartition existing model candidates. No fact can add an atom,
// install a rule, or bind an implementation to a different source.
export function reviseSuggestions(r,position,suggested,withheld){
  const evidence=lookup(r,position);
  for(const [id,required] of guards){
    const [from,to]=evidence.includes(required)?[withheld,suggested]:[suggested,withheld];
    const i=from.indexOf(id);
    if(i!==-1){from.splice(i,1);to.push(id);}
  }
}

if(import.meta.main){
  const [file,flag]=process.argv.slice(2);
  assert(file&&(!flag||flag==='--check'),'Expected private JSON path and optional --check');
  const read=name=>JSON.parse(readFileSync(new URL('../../content/skill-materials/'+name+'.json',import.meta.url),'utf8'));
  const generated=collectFacts(JSON.parse(readFileSync(file,'utf8')),[...read('skills'),...read('unlinked')]);
  if(flag)assert(generated===readFileSync(snapshot,'utf8'),'Stale clause facts');
  else process.stdout.write(generated);
}
