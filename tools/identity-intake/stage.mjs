import {execFileSync} from 'node:child_process';
import {cpSync,existsSync,lstatSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {resolve,delimiter,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {noImports,requireCompiled} from './compile.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
const lake=process.platform==='win32'?'lake.exe':'lake';

// Both the picker and its gallery are reachable from App.tsx. Keep the
// entry point, original asset paths and license notices together.
export const project=Object.freeze(['engine','standard','content','ui','App.tsx','HeroSelection.test.tsx',
  'art','style-review/imprints.ts','style-review/assets/paper','style-review/masters/portraits',
  'docs/art-studio/portraits','nsh.json','tsconfig.json','LICENSE','LICENSES','ASSETS.md']);

export function invoke(cwd,exe,args,input){
  const env={...process.env};
  if(env.LEAN_BIN)env.PATH=env.LEAN_BIN+delimiter+env.PATH;
  const output=execFileSync(exe,args,{cwd,input,encoding:'utf8',windowsHide:true,env,maxBuffer:32*1024*1024});
  return output;
}

export const formal=(dir,...args)=>invoke(resolve(dir,'formal'),lake,
  ['env','lean','-DautoImplicit=false','-DwarningAsError=true','--run','Main.lean',...args]);

const workspaces=new Map();
export function newStage(){
  const parent=resolve(root,'.nsh/verify');
  mkdirSync(parent,{recursive:true});
  const dir=mkdtempSync(resolve(parent,'intake-'));
  workspaces.set(dir,null);
  return dir;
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
  requireCompiled(plan);
  assert.equal(workspaces.get(dir),null,'Expected a fresh staging directory');
  assert.deepEqual(readdirSync(dir),[]);
  workspaces.delete(dir);
  const copy=(name,filter)=>cpSync(resolve(root,name),resolve(dir,name),
    {recursive:true,preserveTimestamps:true,filter});
  assert.equal(readFileSync(resolve(root,'content/compiled/identity-imports.ts'),'utf8').replaceAll('\r\n','\n'),noImports,
    'Nested identity staging is forbidden');
  for(const name of [...project,'tools/skill-materials','tools/verify-identity-pool.mjs'])copy(name,path=>{
    const stat=lstatSync(path);
    assert(stat.isFile()||stat.isDirectory(),'Expected ordinary project files');
    return !basename(path).startsWith('.')&&basename(path)!=='node_modules';
  });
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
  for(const tool of ['play','product','witnesses'])copy('tools/identity-intake/'+tool+'.mjs');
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
  invoke(resolve(dir,'formal'),lake,['build','Main','OpenSha.ReleasedDraft']);
  formal(dir,'generate','../engine/generated.ts');
  for(const name of ['fields','progress'])tool(name,'--check');
  tool('skills','--catalog','--require-all','--output','compiled');
  tool('skills','--input','compiled/catalog.json','--require-all','--output','again');
  for(const file of ['programs','catalog','admission']){
    const read=path=>readFileSync(resolve(dir,path,file+'.json'),'utf8');
    assert.equal(read('compiled'),read('again'),'Non-reproducible catalog '+file);
  }
  workspaces.set(dir,plan);
}

export function runStage(dir,plan){
  requireCompiled(plan);
  assert.equal(workspaces.get(dir),plan,'Expected the matching staged build');
  workspaces.delete(dir);
  invoke(dir,process.execPath,['tools/identity-intake/play.mjs']);
  const report=JSON.parse(readFileSync(resolve(dir,'play.json'),'utf8'));
  assert.equal(report.source,plan.source);
  assert.equal(report.versions,plan.baseline.length+plan.additions.length);
  const ok=formal(dir,'menus','../accepted.ndjson');
  const [,games,steps]=ok.match(/Lean accepted (\d+) complete match(?:es)?, (\d+) submitted moves?\./)??[];
  assert.equal(Number(games),report.games.length,ok);
  assert.equal(Number(steps),report.steps,ok);
  const commands=Number(ok.match(/^Lean matched (\d+) legal commands\.$/m)?.[1]);
  assert.equal(commands,report.commands,ok);
  if(report.negative){
    const result=invoke(resolve(dir,'formal'),lake,
      ['env','lean','-DautoImplicit=false','-DwarningAsError=true','--run','Main.lean','negative','identity'],
      readFileSync(resolve(dir,'rejected.ndjson')));
    assert.equal(result.trim(),'rejected '+report.negative);
  }
  const product='tools/identity-intake/product.mjs';
  const check=JSON.parse(invoke(dir,process.execPath,[product]));
  assert.deepEqual(check.openings,JSON.parse(invoke(root,process.execPath,[product,'--openings'])),
    'Changed installed draft or save bytes');
  assert.equal(check.versions,report.versions);
  assert.equal(check.labels,report.initial);
  const pool=invoke(dir,process.execPath,['tools/verify-identity-pool.mjs']);
  const drafts=JSON.parse(pool.match(/^IDENTITY_POOL (.+)$/m)[1]);
  assert.equal(drafts.products,report.versions);
  assert.equal(drafts.promoted,report.versions);
  return {...report,product:check,drafts,lean:{games:Number(games),steps:Number(steps),commands,rejected:report.negative}};
}
