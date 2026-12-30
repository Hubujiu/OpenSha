import {bundleKind,options} from './options.mjs';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fileURLToPath} from "node:url";
import {mkdtempSync,mkdirSync,readdirSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {inventory,newOutput,publish,readKeys,verifyFiles} from './bundle.mjs';

const keys=['msgs-1178-classic','msgs-467-classic'];
function setup(t){
  const dir=mkdtempSync(join(tmpdir(),'opensha-bundle-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const source=join(dir,'source'),output=join(dir,'output');
  mkdirSync(join(source,'formal','.lake'),{recursive:true});
  writeFileSync(join(source,'formal','.lake','temporary'),'discard');
  writeFileSync(join(source,'formal','Proof.lean'),'checked');
  writeFileSync(join(source,'code.ts'),'throw Error("never execute")');
  const receipt=inventory(source,['code.ts','formal'],keys);
  return {dir,source,output,receipt};
}

test('export is reproducible across traversal orders and excludes the Lean cache',t=>{
  const {source,output,receipt}=setup(t);
  const again=inventory(source,['formal','code.ts'],keys);
  assert.deepEqual(receipt,again);
  assert.equal(receipt.files,3);
  assert.match(receipt.sha256,/^[a-f0-9]{64}$/);
  publish(output,receipt);
  verifyFiles(output,again);
  assert.deepEqual(readKeys(output),keys);
  assert.deepEqual(readdirSync(join(output,'formal')),['Proof.lean']);
  assert.deepEqual(JSON.parse(readFileSync(join(output,'manifest.json'),'utf8')).files.map(x=>x.path),
    ['code.ts','formal/Proof.lean','selection.json']);
});

test('new exports never overwrite existing directories or leave partial copies',t=>{
  const {dir,source,output,receipt}=setup(t);
  assert.throws(()=>publish(output,structuredClone(receipt)),/locally generated/);
  assert.deepEqual(readdirSync(dir),['source']);
  assert.throws(()=>publish(source,receipt),/new output/);
  mkdirSync(output);
  assert.throws(()=>publish(output,receipt),/new output/);
  assert.deepEqual(readdirSync(output),[]);
  assert.throws(()=>newOutput(fileURLToPath(new URL('../../engine/bundle-should-not-exist',import.meta.url))),
    /outside the installed/);
});

test('a matching manifest alone cannot authorize replacement sources or traces',t=>{
  const {output,receipt}=setup(t);
  publish(output,receipt);
  const src=join(output,'formal','Proof.lean');
  writeFileSync(src,'changed');
  assert.throws(()=>verifyFiles(output,receipt),/Different content/);
  writeFileSync(src,'checked');
  const added=join(output,'other');
  mkdirSync(added);
  assert.throws(()=>verifyFiles(output,receipt),/unexpected entry/);
  rmSync(added,{recursive:true});
  rmSync(src);
  assert.throws(()=>verifyFiles(output,receipt),/unexpected entry/);
});

test('selector fields, manifest edits and reissued manifests are checked independently',t=>{
  const {source,output,receipt}=setup(t);
  publish(output,receipt);
  writeFileSync(join(output,'manifest.json'),'{}');
  assert.throws(()=>verifyFiles(output,receipt),/Different content/);
  writeFileSync(join(output,'selection.json'),JSON.stringify({schema:1,reviewed:keys,extra:1},null,2)+'\n');
  assert.throws(()=>readKeys(output),/exact selection/);
  writeFileSync(join(output,'selection.json'),' '.repeat(65537));
  assert.throws(()=>readKeys(output),/Oversized/);
  writeFileSync(join(source,'code.ts'),'tamper()');
  const forged=inventory(source,['formal','code.ts'],keys);
  assert.notEqual(forged.sha256,receipt.sha256);
  rmSync(output,{recursive:true});
  publish(output,forged);
  assert.throws(()=>verifyFiles(output,receipt),/Different content/);
});

test('directory links cannot supply a local receipt or bypass byte verification',t=>{
  const {dir,source,output,receipt}=setup(t);
  publish(output,receipt);
  const alias=join(dir,'alias');
  symlinkSync(output,alias,'junction');
  assert.throws(()=>readKeys(alias),/Expected a directory/);
  assert.throws(()=>verifyFiles(alias,receipt),/Expected a directory/);
  const nested=join(output,'formal');
  rmSync(nested,{recursive:true});
  symlinkSync(join(source,'formal'),nested,'junction');
  assert.throws(()=>verifyFiles(output,receipt),/Expected a directory/);
  assert.throws(()=>inventory(output,['formal'],keys),/regular file/);
});

test('entry names stay inside the source tree and cannot alias one another',t=>{
  const {source}=setup(t);
  for(const path of ['..','../code.ts','/else','formal/../code.ts','C:/x','formal\\Proof.lean'])
    assert.throws(()=>inventory(source,[path],keys),/archive entry/);
  assert.throws(()=>inventory(source,['formal','formal/Proof.lean'],keys),/Repeated archive/);
});

test('command line selects one source of authority and a distinct output',t=>{
  const {source,output,receipt}=setup(t);
  assert.equal(options([]).mode,'--check');
  assert.equal(options(['--admit','--installed','--output',output]).installed,true);
  assert.deepEqual(options(['--trial',...keys.flatMap(k=>['--version',k])]).versions,keys);
  assert.deepEqual(options(['--trial','--subsets']).part,{index:1,total:1});
  assert.deepEqual(options(['--trial','--version',keys[0],'--part','2/3','--subsets']),
    {mode:'--trial',versions:[keys[0]],subsets:true,part:{index:2,total:3}});
  assert.deepEqual(options(['--check','--input',join(source,'code.ts')]).records,['throw Error("never execute")']);
  for(const args of [
    ['--unknown'],['--check','--output',output],['--trial','--output',source],
    ['--trial','--output',output,'--output',output],['--admit','--installed','--installed'],
    ['--admit','--installed','--version',keys[0]],['--admit','--version',keys[0],'--input',join(source,'code.ts')],
    ['--trial','--input',source],['--trial','--output'],['--screen','--installed'],
    ['--check','--subsets'],['--trial','--subsets','--subsets'],['--admit','--subsets'],
    ['--trial','--subsets','--installed'],['--trial','--subsets','--output',output],
    ['--trial','--subsets','--input',join(source,'code.ts')],['--trial','--part','1/2'],
    ['--trial','--subsets','--part','1/2','--part','2/2'],
    ...['0/1','2/1','1/0','2','1/2/3','1/9007199254740992'].map(p=>['--trial','--subsets','--part',p]),
    ['--verify'],['--verify',source,'--version',keys[0]],['--admit','--unknown',output],
    ['--verify-trial'],['--verify-trial',''],['--verify-trial','--installed'],
    ['--verify-trial',output,'--output',output],['--verify-trial',output,'--version',keys[0]],
  ])assert.throws(()=>options(args));
  publish(output,receipt);
  assert.deepEqual(options(['--verify-trial',output]),{mode:'--verify-trial',versions:keys,verify:output});
});

test('verification stays in the requested scope with identical version selections',t=>{
  const {dir,source,output,receipt}=setup(t);
  const game=join(dir,'game');
  writeFileSync(join(source,'App.tsx'),'throw Error("never execute")');
  writeFileSync(join(source,'nsh.json'),'{}');
  const full=inventory(source,['code.ts','formal','App.tsx','nsh.json'],keys);
  publish(game,full);
  publish(output,receipt);
  assert.deepEqual(readFileSync(join(output,'selection.json')),readFileSync(join(game,'selection.json')));
  assert.deepEqual(options(['--verify',game]),{mode:'--verify',versions:keys,verify:game});
  for(const [mode,kind,path,expected,wrong] of [
    ['--verify','playable-source',game,full,output],
    ['--verify-trial','evidence',output,receipt,game],
  ]){
    const request=options([mode,path]);
    assert.equal(bundleKind(request.mode),kind);
    assert.equal(bundleKind(kind==='evidence'?'--trial':'--admit'),kind);
    verifyFiles(request.verify,expected);
    assert.throws(()=>options([mode,wrong]),/Expected .* bundle/);
    assert.throws(()=>verifyFiles(wrong,expected),/unexpected entry/);
  }
  // A removed entry point never turns a broken app into a valid trial.
  rmSync(join(game,'App.tsx'));
  assert.throws(()=>options(['--verify',game]),/playable-source/);
  assert.throws(()=>verifyFiles(game,receipt),/unexpected entry/);
  symlinkSync(source,join(game,'App.tsx'),'junction');
  for(const mode of ['--verify','--verify-trial'])
    assert.throws(()=>options([mode,game]),/Expected .* bundle/);
});
