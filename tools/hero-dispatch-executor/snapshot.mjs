// Offline, private journal backup. The independently trusted latest digest is external.
import {createHash} from 'node:crypto';
import {readFileSync,lstatSync,mkdirSync,rmdirSync,readdirSync,openSync,writeFileSync,fsyncSync,closeSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {parseArgs} from 'node:util';
import {captureJournalSnapshotFiles,validateJournalSnapshotFiles,inspectJournalDirectory} from './guard.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const schema='opensha.dispatch-private-snapshot/1';
function syncDir(dir){const fd=openSync(dir,'r');try{fsyncSync(fd)}finally{closeSync(fd)}}
function writePrivate(file,bytes){const fd=openSync(file,'wx',0o600);try{writeFileSync(fd,bytes);fsyncSync(fd)}finally{closeSync(fd)}}
export function capture(journalDir){
  const files=captureJournalSnapshotFiles(journalDir);
  const bytes=Buffer.from(JSON.stringify({schema,files:[...files].map(([name,content])=>({name,sha256:sha(content),size:content.length,base64:content.toString('base64')}))},null,2)+'\n');
  return {bytes,sha256:sha(bytes),files:files.size};
}
export function verify(bytes,expectedLatestSha256){
  if(!/^[a-f0-9]{64}$/.test(expectedLatestSha256??'')||sha(bytes)!==expectedLatestSha256)throw Error('independently trusted latest snapshot digest unavailable or mismatch');
  const p=JSON.parse(bytes);
  if(p?.schema!==schema||!Array.isArray(p.files))throw Error('invalid snapshot manifest');
  const files=new Map();
  for(const f of p.files){
    if(typeof f?.name!=='string'||files.has(f.name)||typeof f.base64!=='string')throw Error('invalid or duplicate snapshot entry');
    const b=Buffer.from(f.base64,'base64');
    if(b.toString('base64')!==f.base64||b.length!==f.size||sha(b)!==f.sha256)throw Error('snapshot file digest or length mismatch');
    files.set(f.name,b);
  }
  validateJournalSnapshotFiles(files);
  return files;
}
export function restore(journalDir,bytes,expectedLatestSha256){
  const files=verify(bytes,expectedLatestSha256);
  const dir=resolve(journalDir),lock=resolve(dir,'.dispatch-global.lock');
  // Destination must be brand new. Never delete, overwrite or merge existing state.
  mkdirSync(dir,{mode:0o700});
  syncDir(dirname(dir));
  mkdirSync(lock,{mode:0o700});
  // If any unexpected concurrent writer has touched the destination, fail closed.
  // Any failure after this point intentionally retains the lock and partial files.
  if(readdirSync(dir).some(n=>n!=='.dispatch-global.lock'))throw Error('restore destination unexpectedly changed; do not break lock');
  for(const [name,b] of files)writePrivate(resolve(dir,name),b);
  syncDir(dir);
  rmdirSync(lock);syncDir(dir);
  return inspectJournalDirectory(dir);
}
function readSnapshot(file){if(!lstatSync(file).isFile())throw Error('snapshot is not a regular file');return readFileSync(file)}
if(import.meta.main){try{
  const {positionals,values:v}=parseArgs({allowPositionals:true,options:{'journal-dir':{type:'string'},snapshot:{type:'string'},'expected-latest-sha256':{type:'string'}}});
  const [op]=positionals;
  if(positionals.length!==1||!v.snapshot||(!['verify','capture','restore'].includes(op))||((op==='capture'||op==='restore')&&!v['journal-dir']))throw Error('usage: capture|verify|restore --snapshot FILE [--journal-dir DIR] [--expected-latest-sha256 DIGEST]');
  if(op==='capture'){
    const dir=resolve(v['journal-dir']),file=resolve(v.snapshot);
    if(file===dir||file.startsWith(dir+'/'))throw Error('snapshot must be outside the journal directory');
    const result=capture(dir);writePrivate(file,result.bytes);syncDir(dirname(file));
    console.log(JSON.stringify({schema,sha256:result.sha256,files:result.files,externalExecutionAllowed:false,latestness:'not-established',next:'save snapshot bytes and digest to separately durable authorized private storage; verify independent latest digest before any side effect'},null,2));
  }else{
    const b=readSnapshot(v.snapshot),expected=v['expected-latest-sha256'];
    const result=op==='verify'?{files:verify(b,expected).size}:restore(v['journal-dir'],b,expected);
    console.log(JSON.stringify({schema,sha256:expected,result,externalExecutionAllowed:false,latestness:'caller-must-independently-confirm',next:'inspect and reconcile restored exact scope with real provider receipts and current observations; no external permission implied'},null,2));
  }
}catch(e){console.error(e.message);process.exitCode=2;}}
