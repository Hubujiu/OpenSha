import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {allMaterials} from './unlinked.mjs';
import {checkPublished,fingerprint} from './evidence.mjs';

const read=name=>JSON.parse(readFileSync(new URL('../../content/skill-materials/'+name+'.json',import.meta.url)));
const hash=value=>fingerprint(JSON.stringify(value));
const counts=new Map([['一',1],['两',2],['三',3],['四',4],['五',5]]);
const scopes=new Map([['出牌阶段','play'],['你的回合外','otherTurn']]);
const colours=new Map([['黑色','black'],['红色','red']]);
const whenDraw=new Map([
  ['结束阶段','end'],['当你使用一张普通锦囊牌时','trick'],
  ['当你失去装备区里的一张牌后','equipment'],['当你失去最后的手牌时','emptyHand'],
]);

// Read an entire normalized rule, never a match nested in a longer rule.
// The result describes the text only. In particular, hand, equipment,
// other-turn and exchange policies still require a reviewed execution scope.
export function readExpression(text){
  assert.equal(typeof text,'string');
  if(!text.endsWith('。')||text.includes('\n'))return;
  const words=text.slice(0,-1);
  let m=/^(你计算与其他角色|其他角色计算与你)的距离([+-])([1-9])$/u.exec(words);
  if(m)return {family:'distance',owner:m[1].startsWith('你')?'source':'target',delta:Number(m[2]+m[3])};
  m=/^([^，]+)，你可以(多?)摸([一两三四五])张牌$/u.exec(words);
  if(m){
    if(m[1]==='摸牌阶段'&&m[2])return {family:'draw',at:'drawBonus',quantity:counts.get(m[3])};
    if(!m[2]&&whenDraw.has(m[1]))return {family:'draw',at:whenDraw.get(m[1]),quantity:counts.get(m[3])};
  }
  m=/^当你受到(1点)?伤害后，你可以获得([^，。]+?)(?:并摸([一两三四五])张牌)?$/u.exec(words);
  if(m){
    const source=m[2]==='伤害来源的一张牌';
    if(source||['对你造成伤害的牌','造成此伤害的牌'].includes(m[2]))
      return {family:'gain',after:m[1]?'point':'event',from:source?'source':'costs',draw:counts.get(m[3])??0};
  }
  m=/^当一名角色的判定牌生效前，你可以打出一张(黑色|红色)?(手牌|牌)(代替|替换)之$/u.exec(words);
  if(m)return {family:'retrial',from:m[2]==='手牌'?'hand':'owned',color:colours.get(m[1])??null,
    change:m[3]==='代替'?'substitute':'exchange'};
  m=/^(?:(出牌阶段|你的回合外)，)?你可以将一张(黑色|红色|[♠♥♣♦]️?)(手牌|牌)当(?:作|做)?【([^【】]+)】(使用(?:或打出)?)$/u.exec(words);
  if(m)return {family:'convert',window:scopes.get(m[1])??'any',from:m[3]==='手牌'?'hand':'owned',
    property:colours.has(m[2])?'color':'suit',filter:colours.get(m[2])??m[2][0],face:m[4],respond:m[5]!=='使用'};
  m=/^你可以将一张【([^【】]+)】当(?:作)?【([^【】]+)】、【\2】当(?:作)?【\1】使用或打出$/u.exec(words);
  if(m&&m[1]!==m[2])return {family:'swap',first:m[1],second:m[2]};
  const parts=words.split('，');
  if(parts.length===4){
    const need=/^当你需要使用或打出【(闪|杀)】时$/u.exec(parts[0]);
    const ask=/^你可以令所有其他([魏蜀吴群])势力角色依次选择是否打出一张【(闪|杀)】$/u.exec(parts[1]);
    const reply=/^若有角色打出【(闪|杀)】$/u.exec(parts[2]);
    const result=/^视为你使用或打出(?:一张|此)【(闪|杀)】$/u.exec(parts[3]);
    if(need&&ask?.[2]===need[1]&&reply?.[1]===need[1]&&result?.[1]===need[1])
      return {family:'recruit',face:need[1],faction:ask[1]};
  }
}

const signature=skill=>[skill.id,skill.source.revisionId,skill.generalSource?.revisionId??null,skill.ruleFingerprint];
function summarize(skills,expressions){
  const entries=skills.map(signature),groups=new Map();
  for(const entry of entries){
    const fp=entry.at(-1);
    if(!expressions.has(fp))continue;
    if(!groups.has(fp))groups.set(fp,[]);
    groups.get(fp).push(entry);
  }
  assert.equal(expressions.size,groups.size,'Expression outside the material set');
  const rows=[...expressions.keys()].sort().map(ruleFingerprint=>{
    const matches=groups.get(ruleFingerprint);
    return {ruleFingerprint,expression:expressions.get(ruleFingerprint),versions:matches.length,bindings:hash(matches)};
  });
  return {schema:1,scope:'source-expressions-only',total:entries.length,inventory:hash(entries),rows};
}

export function expressionReceipt(inputs){
  const expressions=new Map();
  for(const {skill,clauses} of inputs){
    const text=clauses.slice(1).join(''),fp=skill.ruleFingerprint;
    assert.equal(fingerprint(text),fp,'Expression source does not match its fingerprint');
    const expression=readExpression(text);
    if(expression)expressions.set(fp,expression);
  }
  return summarize(inputs.map(r=>r.skill),expressions);
}

let known;
export function expressionFor(ruleFingerprint){
  if(!known){
    const receipt=read('source-rules');
    checkPin(receipt);
    known=new Map(receipt.rows.map(r=>[r.ruleFingerprint,Object.freeze(r.expression)]));
  }
  return known.get(ruleFingerprint);
}

function checkPin(receipt){
  assert.equal(hash(receipt),'51510e9dafaf868e8c9c91d0ea326dd7eb7929e70ea866ba84fb04ea5b30497f','Unreviewed expression parameters');
}

export function checkExpressions(snapshot,receipt=read('source-rules')){
  checkPin(receipt);
  const expressions=new Map(receipt.rows.map(r=>[r.ruleFingerprint,r.expression]));
  assert.deepEqual(summarize(allMaterials(snapshot),expressions),receipt,'Changed expression associations');
  return expressions;
}

const required={
  distance:['relation.distance','relation.addDistance'],draw:['card.draw'],
  gain:['card.move'],retrial:['card.respond','judgement.resolve'],convert:['card.viewAs'],swap:['card.viewAs'],
  recruit:['response.delegate','card.respond'],
};

// Selected terms and clause coordinates corroborate a reviewed expression.
// They never create one, select an owner or supply missing parameters.
export function checkExpressionEvidence(skill,analysis,expression){
  checkPublished(analysis,skill);
  const {family}=expression;
  assert.deepEqual(skill.types,[family==='distance'?'锁定技':family==='recruit'?'主公技':'一般技'],
    'Unreviewed expression grant');
  const demand=[...required[family]];
  if(family==='gain'&&expression.draw)demand.push('card.draw');
  if((family==='convert'&&expression.respond)||family==='swap')demand.push('card.respond');
  const facts=new Map(analysis.facts.atom);
  for(const atom of demand)assert(facts.get(atom)?.includes(1),'Expression missing clause support for '+atom);
}

export function expressionCoverage(snapshot,expressions){
  const rows=new Map();
  for(const s of allMaterials(snapshot)){
    const e=expressions.get(s.ruleFingerprint);
    if(!e)continue;
    if(!rows.has(e.family))rows.set(e.family,{family:e.family,versions:0,historical:0,derived:0,unlinked:0});
    const r=rows.get(e.family);
    r.versions++;
    if(s.historical)r.historical++;
    if(s.derived)r.derived++;
    if(!s.generalSource)r.unlinked++;
  }
  const families=[...rows.values()].sort((a,b)=>a.family<b.family?-1:1);
  const recognized=families.reduce((n,f)=>n+f.versions,0);
  return {scope:'source-expressions-only',distinct:expressions.size,recognized,
    outsideGrammar:allMaterials(snapshot).length-recognized,families};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [option='--check',directory,...rest]=process.argv.slice(2);
  if(rest.length||!(option==='--check'&&!directory||option==='--checkpoint'&&directory))
    throw Error('Usage: node source-rules.mjs [--check|--checkpoint private-checkpoint]');
  const snapshot={skills:read('skills'),unlinked:read('unlinked')};
  const expressions=checkExpressions(snapshot);
  if(directory){
    const {cachedMaterials}=await import('./analyze.mjs');
    const {inputs}=await cachedMaterials(directory);
    assert.deepEqual(expressionReceipt(inputs),read('source-rules'),'Changed source grammar evidence');
  }
  console.log(JSON.stringify({...expressionCoverage(snapshot,expressions),verifiedOriginals:!!directory}));
}
