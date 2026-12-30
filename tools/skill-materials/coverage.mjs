// Explicit API opt-in. A failure stops the pipeline before report generation.
import {execFileSync} from 'node:child_process';
import {parseArgs} from 'node:util';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const {values:v}=parseArgs({options:{
  work:{type:'string'},fetch:{type:'boolean'},send:{type:'boolean'},
  jobs:{type:'string'},'budget-micros':{type:'string'},publish:{type:'boolean'},
}});
if(!v.work)throw Error('Expected --work DIR outside the checkout');
const work=resolve(v.work),base=fileURLToPath(new URL('.',import.meta.url));
const args=['--work',work];
const options={stdio:'inherit',env:{...process.env}};
delete options.env.OPENAI_API_KEY;
if(v.fetch)execFileSync('python3',[resolve(base,'revisions.py'),work],options);
if(v.send){
  if(!process.env.OPENAI_API_KEY)throw Error('Missing OPENAI_API_KEY');
  const flags=[...args,'--send'];
  for(const key of ['jobs','budget-micros'])if(v[key])flags.push('--'+key,v[key]);
  for(const name of ['api','repair','audit']){
    execFileSync(process.execPath,['--use-env-proxy',resolve(base,'coverage-'+name+'.mjs'),...flags],{stdio:'inherit'});
  }
}
execFileSync(process.execPath,[resolve(base,'coverage-report.mjs'),...args,...(v.publish?['--publish']:[])],options);
