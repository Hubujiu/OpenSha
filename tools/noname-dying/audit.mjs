// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
const folder=resolve(process.argv[2]),runner=resolve(process.argv[3]);
const receipt=JSON.parse(readFileSync(resolve(folder,'receipt.json'),'utf8'));
assert.equal(receipt.source.identity.propertySha256,'08075224bf90858f5eebbc0402a6f3eafbbda5225aae59573b34eb335cdc21db');
assert.equal(receipt.native.commit,'2957cf875d2da4cf9d7472ea8a6e824f5a9a0b3b');
const expected=['6fe67e7b7274eec0707f0f2d4e32478ab2fcc320ad507bc612d8cebcde8dfa60','f33f607d7692fdba0f88b45595361b39414272482551439eb7e4e864dcd552ae','48dc76a89c97d407735d9ec23f5e421a0089f8f932fab3fb0f1715a102af7804'];
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
let count=0,observations=0;
const bundles=expected.map((want,i)=>{
 const path=resolve(folder,'journal-'+i+'.json'),bundle=JSON.parse(readFileSync(path,'utf8'));
 assert.equal(hash(bundle.journal),want);assert.equal(receipt.rows[i].journalSha,want);
 const got=execFileSync(runner,['audit-pack',path],{encoding:'utf8'});
 assert.match(got,/Lean accepted/);console.log(got.trim());count++;observations+=bundle.journal.length;return bundle;
});
const packPath=resolve(folder,'actual-pack.json');writeFileSync(packPath,JSON.stringify(bundles[0].pack)+'\n');
console.log(execFileSync(runner,['check-pack',packPath],{encoding:'utf8'}).trim());
const source=bundles[0],rule=180001;
function step(x){return x.step?.label?.automatic?.note;}
const findAnswer=(j,yes)=>j.find(x=>x.step?.label?.answer?.key.id===rule&&x.step.label.answer.yes===yes).step.label.answer;
const findExec=(j,name)=>j.findIndex(x=>step(x)?.execute?.key.id===rule&&step(x).execute.effect?.[name]);
const findOpen=j=>j.find(x=>step(x)?.opened?.event.point==='濒死').step.label.automatic.note.opened;
const mutants=[
 ['wrong-owner',j=>{findAnswer(j,true).key.owner=1;}],
 ['accepted-effects-after-decline',j=>{findAnswer(j,true).yes=false;}],
 ['different-open-dying-actor',j=>{findOpen(j).event.actor=0;}],
 ['forged-mark-id',j=>{step(j[findExec(j,'mark')]).execute.effect.mark.n=180002;}],
 ['wrong-draw-amount',j=>{step(j[findExec(j,'draw')]).execute.effect.draw.n=1;}],
 ['missing-mark-output',j=>{const i=findExec(j,'mark');assert(j[i+1].output);j.splice(i+1,1);}],
 ['extra-card-output',j=>{const i=findExec(j,'draw');assert(j[i+1].output);const v=j[i+1].output.view;v.people[2].hand++;v.stock--;}],
 ['duplicate-draw-observation',j=>{const i=findExec(j,'draw');j.splice(i,0,structuredClone(j[i]));}],
];
const rejected=[];
for(const [label,mutate] of mutants){
 const b=structuredClone(source);mutate(b.journal);
 const file=resolve(folder,'bad-'+label+'.json');writeFileSync(file,JSON.stringify(b)+'\n');
 const r=spawnSync(runner,['audit-pack',file],{encoding:'utf8'});
 assert.equal(r.status,1,label+': '+r.stdout+' '+r.stderr);
 assert.match(r.stderr,/invalid rule journal/,label);rejected.push(label);
}
const result={schema:'opensha/noname-native-dying-lean-audit/1',candidate:'2e10f14b5bcae5dbdb211f289cb0ed52418be3a3',actualHostRun:52226873359,actualHostArtifact:18020964682,actualHostArtifactDigest:'0f39c4993a1735d03566a258272d407d6b95d7afc1a7df7ee3ff862e18ed6f62',journalHashes:expected,acceptedJournals:count,observations,rejected,scope:'actual closed native portable rule journals checked by existing Lean audit-pack, not identity kernel or complete source semantics',productionEligible:false};
writeFileSync(resolve(folder,'lean-receipt.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
