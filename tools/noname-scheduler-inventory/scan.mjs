// SPDX-License-Identifier: GPL-3.0-only
// Static inventory only. Source reachability is an upper-bound, not execution evidence.
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {posix} from 'node:path';
import assert from 'node:assert/strict';
const ts=createRequire(import.meta.url)(process.env.TS_COMPILER_PATH);
const HOST=new Set(['setTimeout','clearTimeout','setInterval','clearInterval','requestAnimationFrame','cancelAnimationFrame','queueMicrotask','requestIdleCallback','cancelIdleCallback']);
const CLOCK=new Set(['Date.now','performance.now','get.utc','get.time','lib.getUTC','Date','Math.random','crypto.getRandomValues','crypto.randomUUID','Promise.withResolvers','Promise.resolve','Promise.reject']);
const truncate=(s,n=180)=>s.replace(/\s+/g,' ').slice(0,n);
function name(n){if(ts.isIdentifier(n))return n.text;if(ts.isPropertyAccessExpression(n))return name(n.expression)+'.'+n.name.text;if(ts.isElementAccessExpression(n)&&ts.isStringLiteral(n.argumentExpression))return name(n.expression)+'.'+n.argumentExpression.text;return '?'}
function fn(n){return n&&(ts.isFunctionLike(n)||ts.isArrowFunction(n)||ts.isFunctionExpression(n))}
function owner(n,file){const out=[];for(let p=n.parent;p&&p!==file;p=p.parent)if(fn(p)){let label=p.name?.getText(file)??(ts.isVariableDeclaration(p.parent)?p.parent.name.getText(file):null);out.push(label??'<callback>')}return out.reverse().join('/')||'<module>'}
function conditions(n,file){const out=[];for(let child=n,p=n.parent;p&&p!==file;child=p,p=p.parent){if(ts.isIfStatement(p)&&child!==p.expression)out.push((child===p.elseStatement?'else ':'if ')+truncate(p.expression.getText(file)));if(ts.isConditionalExpression(p)&&child!==p.condition)out.push((child===p.whenFalse?'false ':'true ')+truncate(p.condition.getText(file)));if(ts.isBinaryExpression(p)&&child===p.right&&[ts.SyntaxKind.AmpersandAmpersandToken,ts.SyntaxKind.BarBarToken,ts.SyntaxKind.QuestionQuestionToken].includes(p.operatorToken.kind))out.push('rhs '+truncate(p.left.getText(file))+' '+p.operatorToken.getText(file))}return out.reverse().slice(-8)}
function resolverIdentity(a,file){if(!ts.isIdentifier(a))return false;for(let p=a.parent;p&&p!==file;p=p.parent){if(fn(p)&&p.parent&&ts.isNewExpression(p.parent)&&name(p.parent.expression)==='Promise'&&p.parent.arguments?.[0]===p){const n=p.parameters?.[0]?.name;if(n&&ts.isIdentifier(n)&&n.text===a.text)return true}}return false}
function callback(a,file){if(!a)return {shape:'missing'};if(ts.isArrowFunction(a)||ts.isFunctionExpression(a))return {shape:'inline-js',label:truncate(a.getText(file),120)};if(resolverIdentity(a,file))return {shape:'lexical-promise-resolver',label:a.getText(file)};if(ts.isStringLiteral(a))return {shape:'string-callback',label:'literal'};if(ts.isIdentifier(a))return {shape:'identifier-binding-unknown',label:a.getText(file)};if(ts.isPropertyAccessExpression(a))return {shape:'property-binding-unknown',label:name(a)};return {shape:'other-expression-unknown',label:truncate(a.getText(file),120)}}
function inspect(path,source,baseLine=0){
 const sf=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true,path.endsWith('.ts')?ts.ScriptKind.TS:ts.ScriptKind.JS);
 const calls=[],imports=[],dynamic=[],refs=[];let awaits=0,thenCalls=0;
 function location(n){const l=sf.getLineAndCharacterOfPosition(n.getStart(sf));return {path,line:l.line+1+baseLine,column:l.character+1}}
 function walk(n){
  if(ts.isImportDeclaration(n)||ts.isExportDeclaration(n)){const spec=n.moduleSpecifier;if(spec&&ts.isStringLiteral(spec))imports.push({value:spec.text,kind:'static',...location(n)})}
  if(ts.isAwaitExpression(n))awaits++;
  if(ts.isCallExpression(n)){
   const callee=name(n.expression),tail=callee.split('.').at(-1);
   if(n.expression.kind===ts.SyntaxKind.ImportKeyword){if(n.arguments.length&&ts.isStringLiteral(n.arguments[0]))imports.push({value:n.arguments[0].text,kind:'literal-dynamic',...location(n)});else dynamic.push({...location(n),expression:truncate(n.getText(sf)),owner:owner(n,sf),guards:conditions(n,sf)})}
   if(tail==='then'||tail==='finally'||tail==='catch')thenCalls++;
   const kind=HOST.has(tail)?'scheduler':CLOCK.has(callee)?'clock-rng-promise':null;
   if(kind){const row={...location(n),kind,api:kind==='scheduler'?tail:callee,callee,owner:owner(n,sf),guards:conditions(n,sf),call:truncate(n.getText(sf))};if(kind==='scheduler'){row.callback=callback(n.arguments[0],sf);row.delay=n.arguments[1]?truncate(n.arguments[1].getText(sf)):'omitted';row.argCount=n.arguments.length}calls.push(row)}
  }else if(ts.isNewExpression(n)&&['Date','Promise'].includes(name(n.expression)))calls.push({...location(n),kind:'constructor',api:'new '+name(n.expression),owner:owner(n,sf),guards:conditions(n,sf),argCount:n.arguments?.length??0,call:truncate(n.getText(sf))});
  if(ts.isIdentifier(n)&&HOST.has(n.text)){
   let p=n.parent;
   const direct=ts.isCallExpression(p)&&p.expression===n||ts.isPropertyAccessExpression(p)&&p.name===n&&ts.isCallExpression(p.parent)&&p.parent.expression===p;
   if(!direct&&!ts.isPropertyAssignment(p)&&!ts.isMethodDeclaration(p)&&!ts.isFunctionDeclaration(p))refs.push({...location(n),name:n.text,owner:owner(n,sf),expression:truncate(p.getText(sf),100)});
  }
  ts.forEachChild(n,walk);
 }
 walk(sf);return {path,calls,imports,dynamic,refs,awaits,thenCalls,parseDiagnostics:sf.parseDiagnostics?.length??0};
}
if(process.argv.includes('--self-test')){
 const f=inspect('fixture.js',"// setTimeout(a)\n'queueMicrotask(x)'; new Promise(resolve=>setTimeout(resolve,500)); if(flag){setInterval(()=>Date.now(),100)}; const alias=setTimeout; requestAnimationFrame(cb); new Date(); new Date(1); import('./a.js'); import(name); await x; Promise.withResolvers();");
 assert.equal(f.calls.filter(x=>x.api==='setTimeout').length,1);assert.equal(f.calls.find(x=>x.api==='setTimeout').callback.shape,'lexical-promise-resolver');assert.equal(f.calls.find(x=>x.api==='setInterval').guards[0],'if flag');assert.equal(f.refs.length,1);assert.equal(f.imports.length,1);assert.equal(f.dynamic.length,1);assert.equal(f.awaits,1);assert.equal(f.calls.filter(x=>x.api==='new Date').length,2);console.log('SOURCE_SCHEDULER_STATIC_CONTRACT 8 assertions passed');process.exit(0)
}
const root=process.env.SOURCE_ROOT,lock=readFileSync(process.env.CORE_SOURCE_LOCK,'utf8').trim().split('\n').map(l=>{const i=l.indexOf(' ');return {blob:l.slice(0,i),path:l.slice(i+1)}});
const paths=new Set(lock.map(x=>x.path)),files=[];
for(const {path,blob} of lock){
 if(!path.startsWith('apps/core/')&&!path.startsWith('packages/'))continue;
 if(/\.(?:js|ts|mjs|cjs)$/.test(path)&&!path.endsWith('.d.ts'))files.push({...inspect(path,readFileSync(root+'/'+path,'utf8')),blob,segment:'whole'});
 else if(/\.(?:vue|html)$/.test(path)){
  const text=readFileSync(root+'/'+path,'utf8');let idx=0;
  for(const m of text.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)){
   const base=text.slice(0,m.index+m[0].indexOf('>')+1).split('\n').length-1;
   if(m[1].trim())files.push({...inspect(path,m[1],base),blob,segment:'script-'+(++idx)});
  }
 }
}
function resolveImport(from,spec){
 let base;if(spec==='noname')base='apps/core/noname.js';else if(spec.startsWith('@/'))base='apps/core/noname/'+spec.slice(2);else if(spec.startsWith('/'))base='apps/core/'+spec.slice(1);else if(spec.startsWith('.'))base=posix.normalize(posix.join(posix.dirname(from),spec));else return null;
 const variants=[base,base.replace(/\.js$/,'.ts'),base+'.ts',base+'.js',base+'/index.ts',base+'/index.js'];
 return variants.find(x=>paths.has(x))??null;
}
const byPath=new Map();for(const f of files){const a=byPath.get(f.path)??[];a.push(f);byPath.set(f.path,a)}
const roots=['apps/core/noname/entry.ts','apps/core/noname.js','apps/core/mode/identity.js','apps/core/card/standard.js','apps/core/card/extra.js','apps/core/character/standard/index.js'].filter(x=>paths.has(x));
const closure=new Set(roots),front=[...roots];
while(front.length){const p=front.pop();for(const f of byPath.get(p)??[])for(const i of f.imports){const target=resolveImport(p,i.value);if(target&&!closure.has(target)){closure.add(target);front.push(target)}}}
const observedPaths=new Set(['apps/core/noname/get/index.js','apps/core/noname/ui/create/index.js','apps/core/mode/identity.js','apps/core/noname/library/init/index.js','apps/core/noname/init/index.ts','apps/core/noname/init/polyfill.js','apps/core/noname/library/element/player.js','apps/core/noname/library/element/button.js','apps/core/character/xianding/index.js','apps/core/character/sixiang/index.js','apps/core/card/huodong.js']);
const scope=p=>observedPaths.has(p)?'actual-trace-module-or-exact-source-anchor':closure.has(p)?'static-literal-import-closure':/^apps\/core\/(character|card|mode)\//.test(p)?'dynamic-pack-possible-not-excluded':/^apps\/core\/noname\//.test(p)?'core-dynamic-possible-not-excluded':'build-or-other-not-asserted-runtime';
const all=files.flatMap(f=>f.calls.map(c=>({...c,blob:f.blob,scope:scope(f.path)})));
const groups={};for(const c of all){const key=c.scope;const row=groups[key]??={};row[c.api]=(row[c.api]??0)+1}
const scheduler=all.filter(x=>x.kind==='scheduler'),nativeResolvers=scheduler.filter(x=>x.callback?.shape==='lexical-promise-resolver');
const highest=scheduler.filter(x=>['setInterval','clearInterval','requestAnimationFrame','cancelAnimationFrame','queueMicrotask','requestIdleCallback','cancelIdleCallback'].includes(x.api)||x.callback?.shape==='lexical-promise-resolver').filter(x=>x.scope==='actual-trace-module-or-exact-source-anchor'||x.scope==='static-literal-import-closure');
const summary={schema:'opensha/noname-source-scheduler-static-inventory/1',source:'8bacf20aa4be118c50b573678a53b12bf7e34280',tree:'295b698d6407be077fbb1d3b25c6d5237e4f1490',tsVersion:ts.version,lockedPaths:lock.length,parsedSegments:files.length,parsedFiles:byPath.size,parseDiagnosticSegments:files.filter(f=>f.parseDiagnostics).length,parseDiagnostics:files.reduce((n,f)=>n+f.parseDiagnostics,0),roots,staticClosurePaths:closure.size,nonliteralImports:files.reduce((n,f)=>n+f.dynamic.length,0),schedulerReferencesNotDirectCalls:files.reduce((n,f)=>n+f.refs.length,0),awaits:files.reduce((n,f)=>n+f.awaits,0),promiseLikeChainCalls:files.reduce((n,f)=>n+f.thenCalls,0),calls:all.length,schedulerCalls:scheduler.length,lexicalPromiseResolverCallbacks:nativeResolvers.length,groups,highestCount:highest.length,limitations:['Syntactic identifier/property matches do not prove runtime binding.','Literal static closure ignores unknown dynamic imports and external dependencies; no negative reachability proof from absence.','Actual trace module label means observed source module or verified anchor, not every call inside it.','Vue/HTML inline script extraction is bounded syntax-only and no browser lifecycle execution.','Promise-like .then/catch/finally and await counts are not host tasks.','No original rule change, no App runtime, no complete scheduler acceptance.']};
writeFileSync(process.env.OUT_JSON,JSON.stringify({summary,files:files.map(f=>({...f,scope:scope(f.path)})),all},null,2)+'\n');
console.log('SOURCE_SCHEDULER_STATIC_SUMMARY '+JSON.stringify(summary));
for(const row of highest.filter(x=>x.scope==='actual-trace-module-or-exact-source-anchor').concat(highest.filter(x=>x.scope!=='actual-trace-module-or-exact-source-anchor').slice(0,100)))console.log('SOURCE_SCHEDULER_HIGH '+JSON.stringify(row));
for(const row of nativeResolvers.filter(r=>!highest.includes(r)).slice(0,40))console.log('SOURCE_SCHEDULER_OTHER_RESOLVER '+JSON.stringify(row));
