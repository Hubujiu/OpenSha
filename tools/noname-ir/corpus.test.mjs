import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parse} from 'acorn';
import {sha,compile} from './ir-converter.mjs';
import {loadSkills as oldLoad,compile as oldCompile} from './legacy-ir-converter.mjs';
import {loadSkills as previousLoad,compile as previousCompile} from './previous-ir-converter.mjs';
import {normalizeCorpus,readCorpus} from './corpus.mjs';
const root=process.env.NONAME_CODE_ROOT;
if(!root)throw Error('NONAME_CODE_ROOT must be the pinned code-only checkout');
const lock=JSON.parse(readFileSync(new URL('./upstream-lock.json',import.meta.url)));
test('65 exact code blobs, old and new compiler coverage, full field inventory',()=>{
 assert.equal(lock.files.length,65);
 assert.equal(sha(readFileSync(new URL('./legacy-ir-converter.mjs',import.meta.url))),'ef78ffe6b2af95ee3c1bce7198d8b9b15b05fc53020fc4adfc8d7d75edd31ca5');
 assert.equal(sha(readFileSync(new URL('./previous-ir-converter.mjs',import.meta.url))),'dc33368e474a141edeb43384969909ed3623c99081ceb044c068dd9a65686a95');
 let n=0,old=0,previous=0;for(const f of lock.files){const x=oldLoad(root+'/'+f.path),y=previousLoad(root+'/'+f.path);for(const[id]of x.entries){n++;try{oldCompile(x,id);old++}catch{}try{previousCompile(y,id);previous++}catch{}}}
 const r=normalizeCorpus(root,lock,{emitIR:true});
 assert.equal(n,6223);assert.equal(old,8);assert.equal(previous,21);assert.equal(r.topLevel,6223);assert.equal(r.nested,3644);assert.equal(r.topSyntaxAccepted,23);assert.equal(r.nestedSyntaxAccepted,7);assert.equal(r.productionEligible,0);assert.deepEqual(r.loadErrors,[]);
 assert.equal(r.dependencyResolution.resolved,6107);assert.equal(r.dependencyResolution.missing,111);assert.equal(r.dependencyResolution.ambiguous,2);
 for(const id of ['sp2/nhxianshou','sixiang/stddingyi','offline/pkwuku','offline/tybenxiang','sp/pxhefei']){const node=r.nodes.find(x=>x.qualified===id);assert.ok(node?.syntaxAccepted&&node.ir.schema==='opensha.skill-ir/2'&&node.ir.productionEligible===false&&node.source.blob.length===40)}
 assert.ok(r.nodes.some(x=>x.parent&&x.refs.length>0));assert.ok(r.allUnsupportedFieldOccurrences.some(([k])=>k==='mod'));
 console.log('IR_COVERAGE '+JSON.stringify({files:lock.files.length,top:r.topLevel,nested:r.nested,oldTopAccepted:old,previousTopAccepted:previous,newTopAccepted:r.topSyntaxAccepted,newNestedAccepted:r.nestedSyntaxAccepted,dependencies:r.dependencyResolution,topUnsupportedFields:r.allUnsupportedFieldOccurrences.slice(0,15),topBehaviorCalls:r.allBehaviorCallSkillCounts.slice(0,15),elapsedMs:r.elapsedMs,productionEligible:0}));
});
test('source lock tamper/duplicate fails closed without media fetch',()=>{
 const bad=structuredClone(lock);bad.files[0].blob='0'.repeat(40);assert.throws(()=>readCorpus(root,bad),/blob mismatch/);
 const dup={...lock,files:[lock.files[0],lock.files[0]]};assert.throws(()=>readCorpus(root,dup),/duplicate/);
 const media={...lock,files:[{path:'apps/core/character/standard/audio/skill.wav',blob:'0'.repeat(40)}]};assert.throws(()=>readCorpus(root,media),/invalid/);
});
test('unknown JavaScript, rule mods and unresolved dependency forms cannot lower',()=>{
 const cases=[
  'trigger:{player:"phaseJieshuBegin"},forced:true,async content(event,trigger,player){while(true){player.draw()}}',
  'trigger:{player:"phaseJieshuBegin"},forced:true,async content(event,trigger,player){eval("x")}',
  'trigger:{player:"phaseJieshuBegin"},forced:true,mod:{maxHandcard(p,n){return n+1}},async content(event,trigger,player){player.draw()}',
  'inherit:"other",trigger:{player:"phaseJieshuBegin"},forced:true,async content(event,trigger,player){player.draw()}',
  'trigger:{player:"phaseJieshuBegin"},forced:true,async cost(event,trigger,player){event.result=await player.chooseTarget().forResult()},async content(event,trigger,player){player.draw()}',
  'trigger:{player:"phaseJieshuBegin"},forced:true,async content(event,trigger,player){player.discard(event.cards)}',
  'trigger:{player:"phaseJieshuBegin"},async cost(event,trigger,player){event.result=await player.chooseToDiscard({position:"h",chooseonly:true}).forResult()},async content(event,trigger,player){player.draw()}',
  'trigger:{player:"phaseJieshuBegin"},async cost(event,trigger,player){event.result=await player.chooseToDiscard({position:"h",chooseonly:true}).forResult()},async content(event,trigger,player){player.discard(event.cards);if(true){player.discard(event.cards)}}'
 ];
 for(const body of cases){const source='const skills={fixture:{'+body+'}}';const ast=parse(source,{ecmaVersion:'latest'});const p=ast.body[0].declarations[0].init.properties[0];assert.throws(()=>compile({source,entries:new Map([["fixture",p]])},'fixture'))}
});
