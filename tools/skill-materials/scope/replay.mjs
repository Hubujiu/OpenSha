// Verify pre-existing Astra requests, the exact question set and the selected
// reference fragments. Never send a request in this path.
import {resolve} from 'node:path';
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import ts from '../../ability-inventory/node_modules/typescript/lib/typescript.js';
import assert from 'node:assert/strict';
import {hash,read} from '../coverage-input.mjs';
import {variants} from '../closure/variants.mjs';
import {loadAnswers} from '../closure/review.mjs';
import {active,base,work} from './group.mjs';
import {inputs} from './inputs.mjs';
const {first,review,fixed,final,jobs}=variants(work);
const revised=loadAnswers(work,jobs);
const receipts=[first,review,fixed,final,revised].flatMap(r=>r.receipts);
assert.equal(hash(receipts),base.receipts.digest);
const repos=resolve(process.argv[3]),sources=resolve(process.argv[4]);
const files=new Map(execFileSync('git',['-C',repos,'ls-tree','-r',base.commit,'--','apps/core'],{encoding:'utf8',maxBuffer:64000000})
 .trim().split('\n').map(line=>[line.split('\t')[1],line.split(' ')[2].split('\t')[0]]));
const checked=new Map();
const refs=read(resolve(work,'reference.json'));
const byKey=new Map(refs.map(s=>[s.key,s]));
function inspect(s){
 if(!checked.has(s.path)){
  assert(files.has(s.path));
  const bytes=readFileSync(resolve(sources,s.path));
  const blob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  assert.equal(blob,files.get(s.path));
  checked.set(s.path,bytes.toString());
 }
 const source=checked.get(s.path),start=source.indexOf(s.code,source.split('\n').slice(0,s.line-1).join('\n').length);
 assert(start>=0&&source.slice(0,start).split('\n').length===s.line&&hash(s.code)===s.digest,s.key);
 const f=ts.createSourceFile('skill.js','const skill='+s.code,ts.ScriptTarget.Latest,true);
 const sites=new Set(),writes=new Set();
 function record(key){if(key==='directHit')writes.add('U4');if(key==='excluded')writes.add('U3');if(key==='addCount')writes.add('U2')}
 function walk(n){
  if(ts.isPropertyAccessExpression(n))sites.add(n.name.text);
  if(ts.isPropertyAssignment(n)||ts.isMethodDeclaration(n))sites.add(n.name.getText(f));
  if(ts.isBinaryExpression(n)&&n.operatorToken.kind===ts.SyntaxKind.EqualsToken&&ts.isPropertyAccessExpression(n.left))record(n.left.name.text);
  if(ts.isCallExpression(n)&&ts.isPropertyAccessExpression(n.expression)){
   const method=n.expression.name.text,owner=n.expression.expression;
   if(['add','addArray','push'].includes(method)&&ts.isPropertyAccessExpression(owner))record(owner.name.text);
   if(method==='recast'&&n.arguments.length)writes.add('C5');
   if(method==='chooseJunlingFor')writes.add('M3');
   if(method==='createCard2'||method==='createCard'&&n.arguments.length>=3&&!ts.isStringLiteral(n.arguments[1]))writes.add('C4');
  }
  ts.forEachChild(n,walk);
 }
 walk(f);
 return {writes:[...writes].sort(),sites:[...sites].filter(v=>/^(recast|createCard2?|chooseToCompare|chooseJunlingFor|directHit|addCount|excluded|isIn|changeSkills|chooseToUse|chooseUseTarget|insertPhase|turnOver|link|viewCards|showCards|chooseControl|useCard|respond|loseHp|damage|compare|moveCard|forceDie|dieAfter|changeHujia|cardname|cardnature|markSkill|judge)$/.test(v)).sort()};
}
const pool=new Map(inputs().map(x=>[x.i,x]));
const findings=active.map(r=>{
 const k='s'+r.i,a=revised.map.get(k)??fixed.map.get(k)??review.map.get(k),f=pool.get(r.i);
 assert(first.map.has(k)&&review.map.has(k));
 assert.deepEqual(r.parts,r.parts.map((_,j)=>a['c'+j].trim().split(/\s+/)));
 const reasons=[a.gap];
 for(const id of r.groups){
  const d=base.disputes.find(v=>v.id===id);
  if(d.outcome==='outside')reasons.push(id+' '+final.map.get(id).reason);
 }
 assert.equal(reasons.filter(Boolean).join(' / '),f.concern,k);
 const candidates=f.options.map(o=>byKey.get(o.key));
 const ref=r.reference?byKey.get(r.reference.key):null;
 if(ref)assert.equal(ref.digest,r.reference.digest);
 const refs=[...new Set([ref,...candidates].filter(Boolean))].map(s=>({
  key:s.key,path:s.path,line:s.line,digest:s.digest,...inspect(s),selected:s===ref
 }));
 return {i:r.i,reason:f.concern,refs};
});
writeFileSync(resolve(work,'scope-input.json'),JSON.stringify({receiptHash:hash(receipts),findings}),{mode:0o600});
console.log('Astra receipts',receipts.length,'versions',findings.length,'candidates',findings.filter(f=>f.refs.length).length,'selected',findings.filter(f=>f.refs.some(x=>x.selected)).length,'files',checked.size);
