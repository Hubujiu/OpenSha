import {mkdirSync,writeFileSync,renameSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {WikiClient} from './client.mjs';
import {withCheckpoint} from './checkpoint.mjs';
import {buildSnapshot,collect} from './import.mjs';
import {sourceCandidate,checkPublished,fingerprint} from './evidence.mjs';
import {review} from './review.mjs';

// Read an in-progress acquisition without issuing network traffic, skipping
// no category cursors or failed pages. The collection may legitimately be a
// partial prefix; that is recorded independently of the review status.
export async function cachedMaterials(checkpoint){
  const client=new WikiClient({fetcher:async()=>{throw Error('Network disabled');}});
  client.request=async()=>{throw Error('Awaiting acquisition checkpoint');};
  const collection=await collect(withCheckpoint(client,checkpoint));
  const observed=new Map();
  const snapshot=buildSnapshot(collection,{observe:(skill,text)=>observed.set(skill.id,text)});
  const inputs=snapshot.skills.map(skill=>sourceCandidate(skill,observed.get(skill.id)));
  return {collection,snapshot,inputs};
}

export function reportFor(snapshot,result){
  const byId=new Map(snapshot.skills.map(skill=>[skill.id,skill]));
  const checked=new Set();
  for(const row of result.analyzed){
    if(!byId.has(row.id)||checked.has(row.id))throw Error('Duplicate or foreign analysis');
    checkPublished(row,byId.get(row.id));
    checked.add(row.id);
  }
  for(const {id,reason} of result.missing){
    if(!byId.has(id)||checked.has(id)||!['pending','invalid','uncertain'].includes(reason))throw Error('Invalid gap');
    checked.add(id);
  }
  if(checked.size!==byId.size)throw Error('Incomplete analysis accounting');
  const inventory=fingerprint(JSON.stringify(snapshot.skills.map(s=>[s.id,s.source.revisionId,s.ruleFingerprint])));
  return {schema:1,sourceStatus:snapshot.manifest.status,inventory,model:result.model,policy:result.policy,policies:result.policies,
    admission:'material-only',reviewStatus:'unreviewed',total:checked.size,analyzed:result.analyzed,missing:result.missing};
}

function output(file,data){
  const temp=file+'.'+process.pid+'.tmp';
  writeFileSync(temp,JSON.stringify(data)+'\n',{mode:0o600});
  renameSync(temp,file);
}

async function main(){
  const args=parseArgs({options:{
    checkpoint:{type:'string'},work:{type:'string'},request:{type:'boolean'},
    concurrency:{type:'string'},'batch-size':{type:'string'},'budget-micros':{type:'string'},'max-batches':{type:'string'},
  }}).values;
  if(!args.checkpoint||!args.work)throw Error('Expected --checkpoint DIR and --work DIR outside the checkout');
  const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
  const work=resolve(args.work),checkpoint=resolve(args.checkpoint);
  if(work===checkpoint||[work,checkpoint].some(path=>path===root||path.startsWith(root+'/')||path.startsWith(root+'\\')))
    throw Error('Use private directories outside the checkout');
  const {snapshot,inputs}=await cachedMaterials(checkpoint);
  mkdirSync(work,{recursive:true,mode:0o700});
  const result=await review(inputs,{
    work:resolve(work,'batches'),send:args.request===true,concurrency:Number(args.concurrency??2),
    batchSize:Number(args['batch-size']??8),budgetMicros:Number(args['budget-micros']??3000000),
    maxBatches:Number(args['max-batches']??1000),
  });
  const report=reportFor(snapshot,result);
  output(resolve(work,'evidence.json'),report);
  const {analyzed,missing,...meta}=result;
  const summary={...meta,sourceStatus:snapshot.manifest.status,counts:snapshot.manifest.counts,
    parsed:analyzed.length,pending:missing.filter(x=>x.reason==='pending').length,
    invalid:missing.filter(x=>x.reason==='invalid').length,uncertain:missing.filter(x=>x.reason==='uncertain').length};
  console.log(JSON.stringify(summary));
  if(meta.stopped||summary.invalid||summary.uncertain)process.exitCode=2;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  main().catch(()=>{console.error('Material review failed. Check private input, bounds and journal integrity.');process.exitCode=1;});
}
