import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildMap,digest} from './build.mjs';
import {documents} from './markdown.mjs';
import {lookup,selectors} from './query.mjs';
import {html} from './report.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
const usage=['node tools/capability-map/index.mjs [--check | --write | --json]',
  'node tools/capability-map/index.mjs --('+selectors.join('|')+') <value>'].join('\n');

export function snapshots(dir,files,write){
  if(write)mkdirSync(dir,{recursive:true});
  const stale=[];
  for(const [file,content] of Object.entries(files)){
    const path=resolve(dir,file);
    if(write)writeFileSync(path,content);
    else{
      try{if(readFileSync(path,'utf8')!==content)stale.push(file);}
      catch(error){if(error.code==='ENOENT')stale.push(file);else throw error;}
    }
  }
  if(stale.length)throw Error('Stale P0 documents: '+stale.join(', ')+'. Run node tools/capability-map/index.mjs --write');
}

export async function main(args){
  const [flag='--check',value]=args;
  if(flag==='--help'&&args.length===1){console.log(usage);return;}
  const selector=flag.slice(2),query=flag.startsWith('--')&&selectors.includes(selector);
  if(query?args.length!==2||!value.trim():args.length>1||!['--json','--check','--write'].includes(flag))
    throw Error(usage);
  const report=await buildMap();
  if(query){
    const rows=lookup(report,selector,value);
    if(!rows.length)throw Error('No match for '+selector+' '+value);
    console.log(JSON.stringify(rows,null,2));return;
  }
  if(flag==='--json'){console.log(JSON.stringify(report));return;}
  snapshots(resolve(root,'docs/unified/p0'),documents(report),flag==='--write');
  const dir=resolve(root,'.nsh/ci/reports');
  mkdirSync(dir,{recursive:true});
  writeFileSync(resolve(dir,'p0-map.json'),JSON.stringify(report)+'\n');
  writeFileSync(resolve(dir,'p0-map.html'),html(report));
  const s=report.summary;
  console.log('P0_MAP '+JSON.stringify({digest:digest(report),skills:s.knownSkillKeys,profiles:s.profiles,
    effects:s.effectKinds,shapes:s.effectShapes,operations:s.atomicCapabilities,versions:s.materials.versions,
    sourceUnavailable:s.materials.missing}));
  console.log('Wrote .nsh/ci/reports/p0-map.{json,html}');
}

if(import.meta.main)main(process.argv.slice(2)).catch(error=>{console.error(error.message);process.exitCode=1;});
