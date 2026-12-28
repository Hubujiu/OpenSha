// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
const dir=resolve(process.argv[2]),runner=resolve(process.argv[3]);
const receipt=JSON.parse(readFileSync(resolve(dir,'receipt.json'),'utf8'));
const expected=['7d1ddb5195cbf1863bc0a952e99b3c1836d89bf5a91b90d3be503c02e02d10f8','69b3248355074c3facf29638a0f37870cf00699db33390a7ecc732dd7041332b','7f8ec40cf14a37cbfd8f551aa97caf56d182755792849989dcecc0476a0ed23b','bf2edf652bcb849e31c6428f5d6c8c69b768c5409af7e7f4547312b6936d9d64'];
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const bundles=[];let stages=0,observations=0,frames=0;
for(let i=0;i<expected.length;i++){
 const file=resolve(dir,'bundle-'+i+'.json'),b=JSON.parse(readFileSync(file,'utf8'));
 assert.equal(hash(b),expected[i]);assert.equal(receipt.rows[i].bundleSha,expected[i]);bundles.push(b);
 const result=execFileSync(runner,['activation-audit',file],{encoding:'utf8'});assert.match(result,/Lean accepted/);console.log(result.trim());
 // The activation checker also calls the ordinary existing audit-pack.
 stages+=b.steps.length;observations+=b.journal.length;frames+=b.frames.length;
}
const note=x=>x?.step?.label?.automatic?.note;
const changed=[
 ['wrong-stage-target',b=>{b.steps[0].target=(b.steps[0].target+1)%3;}],
 ['wrong-log-usage',b=>{b.steps[0].used=true;}],
 ['wrong-stage-order',b=>{[b.steps[0],b.steps[1]]=[b.steps[1],b.steps[0]];}],
 ['missing-finish-receipt',b=>{b.steps.splice(2,1);}],
 ['forged-history-target',b=>{const f=b.frames.find(x=>x.records.length);f.records[0].target=(f.records[0].target+1)%3;}],
 ['forged-history-count',b=>{const f=b.frames.find(x=>x.records.length);f.stepCount++;}],
 ['wrong-callback-dying-target',b=>{const o=b.journal.find(x=>note(x)?.opened?.event.point==='activationBegin');note(o).opened.event.target=0;}],
 ['false-choice-with-activation',b=>{const x=b.journal.find(x=>x.step?.label?.answer?.key.id===181001&&x.step.label.answer.yes);x.step.label.answer.yes=false;}],
 ['duplicate-stage-receipt',b=>{b.steps.splice(1,0,structuredClone(b.steps[0]));}],
 ['wrong-source-signal',b=>{b.steps[0].source.actor=0;}],
];
const reject=(verb,path,pattern)=>{
 const r=spawnSync(runner,[verb,path],{encoding:'utf8'});
 assert.equal(r.status,1,path+': '+r.stdout+' '+r.stderr);assert.match(r.stderr,pattern);
};
for(const [label,mutate] of changed){
 const bad=structuredClone(bundles[0]);mutate(bad);const p=resolve(dir,'bad-wire-'+label+'.json');writeFileSync(p,JSON.stringify(bad)+'\n');reject('activation-audit',p,/invalid activation ledger/);
}
for(const label of receipt.badPacks)reject('check-pack',resolve(dir,'bad-pack-'+label+'.json'),/invalid rule pack/);
const result={schema:'opensha/noname-activation-lean-receipt/1',nativeCandidate:'7d8346e956934663da916bcdc0925942fcbead7d',hostRun:52229617651,hostArtifact:18022968438,hostArtifactDigest:'135900f3b627d7ce410db71b4a710686b284fb6e13bce12985f75f53e279b9a8',bundleHashes:expected,acceptedBundles:bundles.length,stages,observations,frames,wireRejected:changed.map(x=>x[0]),packRejected:receipt.badPacks,scope:'existing native rules journal and exact typed lifecycle history observation, not whole-source hooks or identity Frame admission',productionEligible:false};
writeFileSync(resolve(dir,'lean-receipt.json'),JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
