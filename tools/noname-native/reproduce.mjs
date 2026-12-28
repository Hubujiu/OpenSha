// SPDX-License-Identifier: GPL-3.0-only
// Reproduce the historic native differential using frozen compiler output.
// Inputs are deliberately not evaluated as upstream JavaScript.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,cpSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,dirname} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {lowerIR,canonical,fingerprint} from './ir-lower.mjs';
const here=dirname(fileURLToPath(import.meta.url));
const evidence=JSON.parse(readFileSync(resolve(here,'lowering-receipt.json'),'utf8'));
const baseline=resolve(process.argv[2]??'');
const git=(...args)=>execFileSync('git',['-C',baseline,...args],{encoding:'utf8'}).trim();
assert.equal(git('rev-parse','HEAD'),evidence.historical);
assert.equal(git('rev-parse','HEAD^{tree}'),'f88fb1c3546b8a14e4b0a670fa5ff60f1cbcda3c');
assert.equal(git('status','--porcelain'),'');
const temporary=mkdtempSync(resolve(tmpdir(),'opensha-native-'));
try {
 for(const root of ['opensha-code','compiled-code'])for(const folder of ['engine','standard']) cpSync(resolve(baseline,folder),resolve(temporary,root,folder),{recursive:true});
 const p=resolve(temporary,'opensha-code/engine/generated.ts');
 const {basePack}=await import(pathToFileURL(p));
 const {readPack}=await import(pathToFileURL(resolve(temporary,'opensha-code/engine/ruleset/pack.ts')));
 const parts=evidence.compiled.map(({binding,ir,lowered})=>{
   const result=lowerIR(ir,binding);
   assert.deepEqual(result,lowered);
   const decoded=readPack(JSON.stringify({version:1,rules:[result.rule],labels:[result.caption]}));
   assert.equal(canonical(decoded.rules[0]),canonical(basePack.rules.find(r=>r.id===binding.ruleId)));
   assert.equal(canonical(decoded.labels[0]),canonical(basePack.labels.find(r=>r.id===binding.ruleId)));
   return result;
 });
 const pack={version:1,rules:basePack.rules.map(r=>parts.find(p=>p.rule.id===r.id)?.rule??r),labels:basePack.labels.map(r=>parts.find(p=>p.caption.id===r.id)?.caption??r)};
 assert.equal(fingerprint(readPack(JSON.stringify(pack))),evidence.nativePackHash);
 assert.equal(canonical(pack),canonical(basePack));
 const generated=readFileSync(p,'utf8');
 const replaced=generated.replace(/^export const basePack = .* as const;$/m,'export const basePack = '+JSON.stringify(pack)+' as const;');
 assert.equal(replaced,generated);
 writeFileSync(resolve(temporary,'compiled-code/engine/generated.ts'),replaced);
 // Negative controls mutate the input, never change trusted digest.
 const {binding,ir}=evidence.compiled[0];
 const bad=[
  x=>{x.effect[0].eval='arbitrary'},x=>{x.sourceSha256='0'.repeat(64)},
  x=>{x.effect[0].count=2},x=>{x.effect[0].count=-1},x=>{x.effect[0].who='eventSource'},
  x=>{x.trigger.actor='global'},x=>{x.trigger.event='dying'},x=>{x.guard={op:'===',args:[{ref:'eventCardType'},{literal:'delay'}]}},
  x=>{x.mode='guozhan'},x=>{x.transport='online'},x=>{x.productionEligible=true},
  x=>{x.effect=[{op:'choiceDiscard',who:'owner',count:1}];x.requirements.push('choiceDiscard')},
 ];
 for(const mutate of bad){const b=structuredClone(ir);mutate(b);assert.throws(()=>lowerIR(b,binding),/Unsupported skill IR:/);}
 for(const {ir} of evidence.negative.filter(x=>x.ir)){assert.throws(()=>lowerIR(ir,{...binding,skill:ir.skill,sourceSha256:ir.sourceSha256,sourceIRDigest:fingerprint(ir)}),/Unsupported skill IR: missing capabilities/);}
 const v2=structuredClone(ir);v2.schema='opensha.skill-ir/1';assert.throws(()=>lowerIR(v2,{...binding,sourceIRDigest:fingerprint(v2)}),/Unsupported skill IR:/);
 cpSync(resolve(here,'differential.mjs'),resolve(temporary,'differential.mjs'));
 execFileSync(process.execPath,[resolve(temporary,'differential.mjs')],{cwd:temporary,stdio:'inherit'});
 const actual=JSON.parse(readFileSync(resolve(temporary,'differential-receipt.json')));
 const expected=JSON.parse(readFileSync(resolve(here,'differential-receipt.json')));
 const omitTimes=x=>({...x,rows:x.rows.map(({submitMs,...r})=>r)});
 assert.deepEqual(omitTimes(actual),omitTimes(expected));
 console.log('Native lowering reproducible: 2 pinned IRs, 15 rejects, exact native pack and actual trace receipts');
}finally{rmSync(temporary,{recursive:true,force:true});}
