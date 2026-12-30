// Offline. The checkout and the parsed reference index stay outside the repo.
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import ts from '../../ability-inventory/node_modules/typescript/lib/typescript.js';
import {read,hash} from '../coverage-input.mjs';
import assert from 'node:assert/strict';
const here=fileURLToPath(new URL('.',import.meta.url));
const [index,checkout,src]=process.argv.slice(2);
const ref=new Map(read(resolve(index)).map(s=>[s.key,s]));
const commit=read(resolve(here,'../../../docs/unified/closure.json')).commit;
const files=new Map(execFileSync('git',['-C',resolve(checkout),'ls-tree','-r',commit,'--','apps/core'],{encoding:'utf8',maxBuffer:64000000})
 .trim().split('\n').map(line=>[line.split('\t')[1],line.split(' ')[2].split('\t')[0]]));
const opened=new Map();
// Single-duel opening rules are not part of the character translation index.
const path='apps/core/mode/single.js';
const single=ts.createSourceFile(path,readFileSync(resolve(src,path),'utf8'),ts.ScriptTarget.Latest,true);
function collect(node){
 const line=single.getLineAndCharacterOfPosition(node.getStart(single)).line+1;
 const key=({639:'cuorui',1921:'huwei',2019:'sgrenwang',2108:'pianyi'})[line];
 if(key&&(ts.isIfStatement(node)&&key==='cuorui'||ts.isPropertyAssignment(node)&&node.name.getText(single)===key)){
  const code=(node.initializer??node).getText(single);
  ref.set('single.'+key,{code,digest:hash(code),path,line});
 }
 ts.forEachChild(node,collect);
}
collect(single);
function inspect(k){
 const {code,digest,path,line}=ref.get(k);
 if(!opened.has(path)){
  assert(files.has(path),path);
  const bytes=readFileSync(resolve(src,path));
  assert.equal(createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex'),files.get(path));
  const text=bytes.toString(),starts=[0];
  for(const m of text.matchAll(/\n/g))starts.push(m.index+1);
  opened.set(path,{text,starts});
 }
 const {text,starts}=opened.get(path);
 assert.equal(hash(code),digest,k);
 const pos=text.indexOf(code,starts[line-1]);
 assert(pos>=0&&pos<(starts[line]??text.length),k);
 const f=ts.createSourceFile('fragment.js',k==='single.cuorui'?code:'const skill='+code,ts.ScriptTarget.Latest,true);
 assert.equal(f.parseDiagnostics.length,0,k);
 const ops={};
 function note(kind,node){(ops[kind]??=[]).push(line+f.getLineAndCharacterOfPosition(node.getStart(f)).line)}
 function walk(n){
  if(ts.isBinaryExpression(n)&&n.operatorToken.kind===ts.SyntaxKind.EqualsToken&&ts.isPropertyAccessExpression(n.left)){
    if(['directHit','excluded','addCount'].includes(n.left.name.text))note(n.left.name.text,n);
  }
  if(ts.isPropertyAssignment(n)&&n.name.getText(f)==='addCount'&&n.initializer.kind===ts.SyntaxKind.FalseKeyword)note('addCount',n);
  if(ts.isCallExpression(n)&&ts.isPropertyAccessExpression(n.expression)){
   const key=n.expression.name.text,obj=n.expression.expression;
   if(key==='set'&&n.arguments[0]?.text==='addCount'&&n.arguments[1]?.kind===ts.SyntaxKind.FalseKeyword)note('addCount',n);
   if(['add','addArray','push'].includes(key)&&ts.isPropertyAccessExpression(obj)&&['directHit','excluded'].includes(obj.name.text))note(obj.name.text,n);
   if(['recast','chooseJunlingFor','createCard2','chooseToUse','chooseUseTarget','chooseToRespond','turnOver','link','changeSkills','addSkills','chooseToCompare','chooseToGuanxing','respond','die','judge','insertPhase','cancel','damage','gain','loseAsync','viewCards','showCards','chooseButton','chooseControl','useCard','changeSkin','setAvatarQueue'].includes(key))note(key,n);
   if(key==='createCard'&&obj.getText(f)==='game')note(key,n);
   if(key==='damage'&&n.arguments.some(a=>a.text==='unreal'))note('unreal',n);
  }
  ts.forEachChild(n,walk);
 }
 walk(f);
 return {path,line,digest,ops};
}
const keys=[...new Set(['first','second','third','fourth'].flatMap(file=>read(resolve(here,file+'.json')).map(r=>r.key)).filter(Boolean))].sort();
const data={commit,skills:Object.fromEntries(keys.map(k=>[k,inspect(k)]))};
const dest=resolve(here,'sources.json');
if(process.argv.includes('--write'))writeFileSync(dest,JSON.stringify(data,null,1)+'\n');
else assert.equal(hash(read(dest)),hash(data));
console.log(keys.length,'keys',opened.size,'files');
