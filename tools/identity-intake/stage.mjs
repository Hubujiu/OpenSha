import {execFileSync} from 'node:child_process';
import {cpSync,existsSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {resolve,delimiter,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {noImports} from './compile.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
const lake=process.platform==='win32'?'lake.exe':'lake';

export function invoke(cwd,exe,args,input){
  const env={...process.env};
  if(env.LEAN_BIN)env.PATH=env.LEAN_BIN+delimiter+env.PATH;
  const output=execFileSync(exe,args,{cwd,input,encoding:'utf8',windowsHide:true,env,maxBuffer:32*1024*1024});
  return output;
}

export const formal=(dir,...args)=>invoke(resolve(dir,'formal'),lake,
  ['env','lean','-DautoImplicit=false','-DwarningAsError=true','--run','Main.lean',...args]);

export function newStage(){
  const parent=resolve(root,'.nsh/verify');
  mkdirSync(parent,{recursive:true});
  return mkdtempSync(resolve(parent,'intake-'));
}

// Lake compiles native objects through transient .c.o-*.export.tmp files.
// Enumerate before copying so a concurrent link cannot remove a temporary
// file between cpSync's directory scan and its lstat. Lean verifies hashes
// and rebuilds invalid or missing modules inside the isolated directory.
export function copyBuildInputs(source,destination){
  mkdirSync(destination,{recursive:true});
  for(const item of readdirSync(source,{withFileTypes:true})){
    const src=resolve(source,item.name),dest=resolve(destination,item.name);
    if(item.isDirectory())copyBuildInputs(src,dest);
    else if(item.isFile()&&/^[^.]+\.(?:trace|(?:olean|ilean|c)(?:\.hash)?)$/.test(item.name)){
      cpSync(src,dest,{preserveTimestamps:true});
    }
  }
}

// This is an ordinary closed build with different data. The Node process
// running the production catalog never imports the alternative roster.
export function buildStage(dir,plan){
  const copy=(name,filter)=>cpSync(resolve(root,name),resolve(dir,name),
    {recursive:true,preserveTimestamps:true,filter});
  assert.equal(readFileSync(resolve(root,'content/compiled/identity-imports.ts'),'utf8').replaceAll('\r\n','\n'),noImports,
    'Nested identity staging is forbidden');
  for(const name of ['engine','standard','content','tools/skill-materials'])copy(name);
  for(const tool of ['roster','actions','challenges','events','queries','kinds','skills','fields','progress','grants'])copy('tools/compile-'+tool+'.mjs');
  copy('formal',path=>!['.lake','states','.nsh'].includes(basename(path)));
  // Lake checks normal content hashes and invalidates all dependent modules.
  // A cold tree is also supported. Never copy the production executable.
  for(const sub of ['lib/lean','ir']){
    const path='formal/.lake/build/'+sub;
    if(existsSync(resolve(root,path)))copyBuildInputs(resolve(root,path),resolve(dir,path));
  }
  const emit=(path,bytes)=>writeFileSync(resolve(dir,path),bytes);
  for(const [file,contents] of Object.entries(plan.artifacts))emit(file,contents);
  const {artifacts,...manifest}=plan;
  emit('plan.json',JSON.stringify(manifest,null,2)+'\n');
  copy('tools/identity-intake/play.mjs');
  const tool=(name,...args)=>invoke(dir,process.execPath,['tools/compile-'+name+'.mjs',...args]);
  tool('roster','--check');
  for(const name of ['kinds','challenges','actions','events','queries']){
    tool(name,'--write');
    tool(name,'--check');
  }
  // Resolve printed grants from the staged programs before generating
  // the host table. Compare that table only after the independent build.
  for(const name of ['fields','progress'])tool(name,'--write');
  // Main also imports ReplayWire. Its decoder has to be rebuilt against the
  // staged Frame even when the public OpenSha library is already current.
  invoke(resolve(dir,'formal'),lake,['build','Main']);
  formal(dir,'generate','../engine/generated.ts');
  for(const name of ['fields','progress'])tool(name,'--check');
  tool('skills','--catalog','--require-all','--output','compiled');
  tool('skills','--input','compiled/catalog.json','--require-all','--output','again');
  for(const file of ['programs','catalog','admission']){
    const read=path=>readFileSync(resolve(dir,path,file+'.json'),'utf8');
    assert.equal(read('compiled'),read('again'),'Non-reproducible catalog '+file);
  }
}

export function runStage(dir,plan){
  invoke(dir,process.execPath,['tools/identity-intake/play.mjs']);
  const report=JSON.parse(readFileSync(resolve(dir,'play.json'),'utf8'));
  assert.equal(report.source,plan.source);
  assert.equal(report.versions,plan.baseline.length+plan.additions.length);
  const ok=formal(dir,'verify','../accepted.ndjson');
  const [,games,steps]=ok.match(/Lean accepted (\d+) complete match(?:es)?, (\d+) submitted moves?\./)??[];
  assert.equal(Number(games),report.games.length,ok);
  assert.equal(Number(steps),report.steps,ok);
  if(report.negative){
    const result=invoke(resolve(dir,'formal'),lake,
      ['env','lean','-DautoImplicit=false','-DwarningAsError=true','--run','Main.lean','negative','identity'],
      readFileSync(resolve(dir,'rejected.ndjson')));
    assert.equal(result.trim(),'rejected '+report.negative);
  }
  return {...report,lean:{games:Number(games),steps:Number(steps),rejected:report.negative}};
}
