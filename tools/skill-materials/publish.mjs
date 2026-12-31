import {dirname,resolve,relative,isAbsolute,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';
import {cachedMaterials} from './analyze.mjs';
import {review} from './review.mjs';
import {reportFor} from './report.mjs';
import {saveSnapshot} from './import.mjs';
import {verifySnapshot} from './verify.mjs';

function contains(parent,child){
  const path=relative(parent,child);
  return path!=='..'&&!path.startsWith('..'+sep)&&!isAbsolute(path);
}

// Rebuild both artifacts from their own source of truth. Never trust an
// externally edited evidence file, and never make a network request here.
export async function publish({checkpoint,work,output}){
  const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
  if(!checkpoint||!work||!output)throw Error('Expected --checkpoint DIR --work DIR --output DIR');
  const dirs=[checkpoint,work,output].map(path=>resolve(path));
  if(dirs.some((a,i)=>dirs.some((b,j)=>i!==j&&contains(a,b)))||
      dirs.slice(0,2).some(path=>contains(root,path)))throw Error('Separate private inputs from the public output');
  const {snapshot,inputs}=await cachedMaterials(dirs[0]);
  if(!inputs.length)throw Error('No source materials in checkpoint');
  const result=await review(inputs,{work:resolve(dirs[1],'batches'),send:false});
  if(result.requests!==0)throw Error('Unexpected network activity');
  snapshot.evidence=reportFor(snapshot,result);
  const receipt=await saveSnapshot(dirs[2],snapshot);
  return {...receipt,...await verifySnapshot(dirs[2])};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {values}=parseArgs({options:{checkpoint:{type:'string'},work:{type:'string'},output:{type:'string'}}});
  publish(values).then(result=>{
    console.log(JSON.stringify(result));
    if(!result.published||result.status!=='complete'||result.analysis?.missing||result.analysis?.unmapped)process.exitCode=2;
  }).catch(error=>{console.error(error.message);process.exitCode=1;});
}
