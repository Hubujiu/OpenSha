// Private checkpoint transport only. Reuses the original guard and restore.
// No send, claim, network, ledger or journal execution adapter.
import {createHash} from 'node:crypto';
import {gzipSync,gunzipSync} from 'node:zlib';
import {readFileSync,readdirSync,lstatSync,mkdirSync,openSync,writeFileSync,fsyncSync,closeSync} from 'node:fs';
import {resolve,dirname,relative,isAbsolute,sep} from 'node:path';
import {parseArgs} from 'node:util';
import {captureJournalSnapshotFiles,validateJournalSnapshotFiles,inspectJournalDirectory} from '../hero-dispatch-executor/guard.mjs';
import {verify as verifyLegacy,restore as restoreLegacy} from '../hero-dispatch-executor/snapshot.mjs';

const manifestSchema='opensha.dispatch-chunk-manifest/1',pointerSchema='opensha.dispatch-chunk-head/1',chunkSchema='opensha.dispatch-chunk/1';
const legacySchema='opensha.dispatch-private-snapshot/1',maxRaw=8*1024*1024,maxFiles=12000,maxTotal=512*1024*1024;
export const sha=b=>createHash('sha256').update(b).digest('hex');
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const modeOK=x=>x==='simulation'||x==='coordination';
const streamOK=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{8,80}$/.test(x);
const int=(x,min=1,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const json=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const sorted=files=>[...files].sort(([a],[b])=>a<b?-1:a>b?1:0);
const namePattern=/^[a-f0-9]{64}\.(simulation|coordination)\.dispatch-journal\.json(?:\.guard\.json)?$/;
const stateName=name=>name.endsWith('.dispatch-journal.json');
function object(bytes){
  check(Buffer.isBuffer(bytes),'missing exact bytes');const s=bytes.toString('utf8');
  check(Buffer.from(s,'utf8').equals(bytes),'invalid UTF-8');
  const o=JSON.parse(s);check(o&&typeof o==='object'&&!Array.isArray(o),'not an object');return o;
}
function exactKeys(o,keys){return o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('|')===keys.slice().sort().join('|')}
function previousPoint(x){
  check(exactKeys(x,['kind','sequence','sha256'])&&['genesis','legacy','chunked'].includes(x.kind)&&digest(x.sha256)&&int(x.sequence,x.kind==='genesis'?0:1,Number.MAX_SAFE_INTEGER-1)&&(x.kind!=='genesis'||x.sequence===0),'invalid independently bound predecessor');
  return x;
}
function trustedHead(x){check(x&&streamOK(x.streamId)&&modeOK(x.mode)&&int(x.sequence)&&digest(x.sha256),'independently trusted current head (stream/mode/sequence/digest) required');return x;}
function index(files,mode){
  check(files instanceof Map&&files.size>0&&files.size<=maxFiles,'invalid/empty/overlarge journal file set');
  const rows=sorted(files).map(([name,bytes])=>{
    check(namePattern.exec(name)?.[1]===mode&&Buffer.isBuffer(bytes),'wrong mode or unknown journal filename');
    return [name,bytes.length,sha(bytes)];
  });
  const bytes=rows.reduce((s,r)=>s+r[1],0);check(bytes<=maxTotal,'journal snapshot too large');
  validateJournalSnapshotFiles(files);
  return {count:rows.length,bytes,sha256:sha(Buffer.from(JSON.stringify(rows)))};
}
export function checkProgress(before,after){
  let changed=false;
  for(const [name,bytes] of before){
    check(after.has(name),'rollback or deletion of previous journal/sidecar');
    if(!stateName(name)){
      const paired=name.slice(0,-'.guard.json'.length);
      if(before.get(paired)?.equals(after.get(paired)))check(bytes.equals(after.get(name)),'sidecar changed without its journal transition');
      continue;
    }
    const next=after.get(name);if(bytes.equals(next))continue;
    const old=object(bytes),n=object(next);
    check(!['done','aborted'].includes(old.phase),'terminal journal rewritten');
    check(n.taskId===old.taskId&&n.mode===old.mode&&n.createdAt===old.createdAt&&n.history.length>old.history.length&&old.history.every((e,i)=>equal(e,n.history[i]))&&n.sendAttempt>=old.sendAttempt,'rollback, divergent or non-appended journal history');
    changed=true;
  }
  if(after.size>before.size)changed=true;
  return changed;
}
function chunkName(i,s){return 'chunk-'+String(i).padStart(5,'0')+'-'+s.slice(0,12)+'.gz'}
function entry(name,b){return {name,bytes:b.length,sha256:sha(b),base64:b.toString('base64')}}
function previousFiles(options){
  const p=previousPoint(options.previous);
  if(p.kind==='genesis'){
    check(options.genesisConfirmed===true&&!options.previousBundle&&!options.previousLegacyBytes,'explicit independently verified empty-history genesis required');
    return null;
  }
  if(p.kind==='legacy'){
    check(!options.previousBundle&&Buffer.isBuffer(options.previousLegacyBytes),'previous exact legacy snapshot bytes required');
    return verifyLegacy(options.previousLegacyBytes,p.sha256);
  }
  check(!options.previousLegacyBytes&&options.previousBundle instanceof Map,'previous exact chunked archive required');
  return verifyBundle(options.previousBundle,{streamId:options.streamId,mode:options.mode,sequence:p.sequence,sha256:p.sha256}).files;
}
export function pack(files,options){
  check(streamOK(options?.streamId)&&modeOK(options.mode),'explicit archive stream/mode required');
  const limit=options.chunkTargetBytes??256*1024;check(int(limit,32768,maxRaw),'invalid chunk target');
  const prior=previousPoint(options.previous),before=previousFiles(options),idx=index(files,options.mode);
  let progress='genesis-proposal-only';
  if(before){
    index(before,options.mode);const changed=checkProgress(before,files);
    // Only the legacy representation migration may create a new ordered
    // checkpoint with identical bytes. Standard chunked no-op is not a transition.
    check(changed||prior.kind==='legacy','no new journal transition; keep the existing head');
    progress=changed?'appended-history':'legacy-repack-no-new-journal-transition';
  }
  const entries=sorted(files).map(([name,b])=>entry(name,b));
  const prefix=Buffer.from('{"schema":"'+chunkSchema+'","files":['),suffix=Buffer.from(']}');
  const bundle=new Map(),chunks=[];let group=[],encoded=[],rawSize=prefix.length+suffix.length;
  function flush(){
    if(!group.length)return;
    const parts=[prefix,...encoded.flatMap((b,i)=>i?[Buffer.from(','),b]:[b]),suffix],raw=Buffer.concat(parts);
    check(raw.length===rawSize&&raw.length<=maxRaw,'chunk raw limit exceeded');
    const zipped=gzipSync(raw,{level:9,mtime:0}),gzipSha256=sha(zipped),i=chunks.length+1,file=chunkName(i,gzipSha256);
    bundle.set(file,zipped);chunks.push({index:i,file,rawBytes:raw.length,rawSha256:sha(raw),gzipBytes:zipped.length,gzipSha256,entries:group.length,first:group[0].name,last:group.at(-1).name});
    group=[];encoded=[];rawSize=prefix.length+suffix.length;
  }
  for(const e of entries){
    const b=Buffer.from(JSON.stringify(e));
    check(prefix.length+suffix.length+b.length<=maxRaw,'single journal file too large for a safe chunk');
    if(group.length&&rawSize+b.length+1>limit)flush();
    rawSize+=b.length+(group.length?1:0);group.push(e);encoded.push(b);
  }
  flush();
  const sequence=prior.sequence+1,manifest={schema:manifestSchema,streamId:options.streamId,mode:options.mode,sequence,previous:prior,progress,fileIndex:idx,chunks};
  const mb=json(manifest),pointer={schema:pointerSchema,streamId:options.streamId,mode:options.mode,sequence,previous:prior,manifestSha256:sha(mb)},pb=json(pointer);
  bundle.set('manifest.json',mb);bundle.set('head.json',pb);
  const head={streamId:pointer.streamId,mode:pointer.mode,sequence,sha256:sha(pb)};
  // This is a proposed external compare-and-swap, never an actual storage write.
  return {bundle,head,manifest,admission:{expected:{streamId:options.streamId,mode:options.mode,sequence:prior.sequence,sha256:prior.sha256},next:head,
    externalExecutionAllowed:false,sideEffectPerformed:false,independentHeadCASRequired:true}};
}
export function verifyBundle(bundle,expected){
  const trust=trustedHead(expected);
  check(bundle instanceof Map&&bundle.size>=3&&bundle.size<=maxFiles+2,'invalid/empty archive');
  const pb=bundle.get('head.json'),mb=bundle.get('manifest.json');check(Buffer.isBuffer(pb)&&sha(pb)===trust.sha256,'trusted current head digest mismatch (stale or damaged archive)');
  const p=object(pb);check(exactKeys(p,['schema','streamId','mode','sequence','previous','manifestSha256'])&&p.schema===pointerSchema&&p.streamId===trust.streamId&&p.mode===trust.mode&&p.sequence===trust.sequence&&digest(p.manifestSha256),'head stream, mode, sequence or schema mismatch');
  const prior=previousPoint(p.previous);check(prior.sequence+1===p.sequence,'non-contiguous sequence');
  check(Buffer.isBuffer(mb)&&sha(mb)===p.manifestSha256,'manifest missing or digest mismatch');
  const m=object(mb);check(exactKeys(m,['schema','streamId','mode','sequence','previous','progress','fileIndex','chunks'])&&m.schema===manifestSchema&&m.streamId===p.streamId&&m.mode===p.mode&&m.sequence===p.sequence&&equal(m.previous,p.previous)&&['genesis-proposal-only','appended-history','legacy-repack-no-new-journal-transition'].includes(m.progress),'manifest not bound to head');
  check((prior.kind==='genesis')===(m.progress==='genesis-proposal-only')&&(m.progress!=='legacy-repack-no-new-journal-transition'||prior.kind==='legacy'),'wrong progress/predecessor relationship');
  check(exactKeys(m.fileIndex,['count','bytes','sha256'])&&int(m.fileIndex.count,1,maxFiles)&&int(m.fileIndex.bytes,1,maxTotal)&&digest(m.fileIndex.sha256),'invalid complete file index');
  check(Array.isArray(m.chunks)&&m.chunks.length>0&&bundle.size===m.chunks.length+2,'missing/extra chunk(s)');
  const all=new Map();let last='',total=0;
  for(const [n,c] of m.chunks.entries()){
    check(exactKeys(c,['index','file','rawBytes','rawSha256','gzipBytes','gzipSha256','entries','first','last'])&&c.index===n+1&&digest(c.gzipSha256)&&digest(c.rawSha256)&&c.file===chunkName(n+1,c.gzipSha256)&&int(c.rawBytes,1,maxRaw)&&int(c.gzipBytes,1,maxRaw+65536)&&int(c.entries,1,maxFiles)&&typeof c.first==='string'&&typeof c.last==='string','malformed, duplicate or out-of-order chunk');
    const b=bundle.get(c.file);check(Buffer.isBuffer(b)&&b.length===c.gzipBytes&&sha(b)===c.gzipSha256,'missing or corrupt compressed chunk');
    const raw=gunzipSync(b,{maxOutputLength:c.rawBytes});check(raw.length===c.rawBytes&&sha(raw)===c.rawSha256,'wrong decompressed bytes');
    const x=object(raw);check(exactKeys(x,['schema','files'])&&x.schema===chunkSchema&&Array.isArray(x.files)&&x.files.length===c.entries&&x.files[0]?.name===c.first&&x.files.at(-1)?.name===c.last,'chunk index/content mismatch');
    for(const f of x.files){
      check(exactKeys(f,['name','bytes','sha256','base64'])&&namePattern.exec(f.name)?.[1]===p.mode&&f.name>last&&!all.has(f.name)&&int(f.bytes,1,maxRaw)&&digest(f.sha256)&&typeof f.base64==='string','invalid, duplicate, wrong-mode or out-of-order file');
      const bytes=Buffer.from(f.base64,'base64');check(bytes.toString('base64')===f.base64&&bytes.length===f.bytes&&sha(bytes)===f.sha256,'file digest/length mismatch');
      total+=bytes.length;check(total<=maxTotal&&all.size<maxFiles,'snapshot size/file limit exceeded');all.set(f.name,bytes);last=f.name;
    }
  }
  const idx=index(all,p.mode);check(equal(idx,m.fileIndex),'whole file set missing, extra or reordered');
  return {files:all,head:trust,manifest:m,externalExecutionAllowed:false,latestness:'only-as-good-as-independently-trusted-head'};
}
export function publishProposal(currentTrusted,nextBundle,nextTrusted){
  const current=trustedHead(currentTrusted),verified=verifyBundle(nextBundle,nextTrusted),p=verified.manifest.previous;
  check(current.streamId===verified.head.streamId&&current.mode===verified.head.mode&&current.sequence===p.sequence&&current.sha256===p.sha256&&p.kind!=='genesis','head CAS predecessor changed or wrong stream');
  return {expected:current,next:verified.head,externalExecutionAllowed:false,sideEffectPerformed:false,independentHeadCASRequired:true};
}
const archiveName=name=>name==='head.json'||name==='manifest.json'||/^chunk-[0-9]{5}-[a-f0-9]{12}\.gz$/.test(name);
function syncDir(dir){const fd=openSync(dir,'r');try{fsyncSync(fd)}finally{closeSync(fd)}}
function privateWrite(path,b){const fd=openSync(path,'wx',0o600);try{writeFileSync(fd,b);fsyncSync(fd)}finally{closeSync(fd)}}
export function writeArchive(dir,bundle){
  check(bundle instanceof Map&&bundle.has('head.json')&&bundle.has('manifest.json')&&[...bundle].every(([name,b])=>archiveName(name)&&Buffer.isBuffer(b)),'malformed archive output or unsafe filename');
  const d=resolve(dir);mkdirSync(d,{mode:0o700});syncDir(dirname(d));
  // Commit pointer last; a partial directory is never accepted, overwritten or cleaned.
  for(const [name,b] of bundle)if(name!=='head.json')privateWrite(resolve(d,name),b);
  syncDir(d);privateWrite(resolve(d,'head.json'),bundle.get('head.json'));syncDir(d);
}
export function readArchive(dir){
  const d=resolve(dir);check(lstatSync(d).isDirectory(),'not a regular private archive directory');
  const names=readdirSync(d).sort();check(names.length<=maxFiles+2,'too many archive entries');
  const out=new Map();let bytes=0;
  for(const name of names){
    check(archiveName(name),'unknown archive entry');
    const path=resolve(d,name),s=lstatSync(path);check(s.isFile()&&s.size<=maxRaw+65536,'invalid or overlarge archive file');bytes+=s.size;check(bytes<=maxTotal,'archive size limit exceeded');out.set(name,readFileSync(path));
  }
  return out;
}
export function capture(journalDir,options){return pack(captureJournalSnapshotFiles(journalDir),options)}
export function restore(journalDir,bundle,expected){
  const checked=verifyBundle(bundle,expected);
  const b=json({schema:legacySchema,files:sorted(checked.files).map(([name,content])=>({name,sha256:sha(content),size:content.length,base64:content.toString('base64')}))});
  // The independently trusted external chunk head was verified above. The
  // computed legacy digest is an internal exact-format bridge, not a new trust anchor.
  return restoreLegacy(journalDir,b,sha(b));
}
function inside(parent,child){const r=relative(resolve(parent),resolve(child));return r===''||(!r.startsWith('..'+sep)&&r!=='..'&&!isAbsolute(r))}
function readRegular(path){const s=lstatSync(path);check(s.isFile()&&s.size<=maxTotal,'not a bounded regular private file');return readFileSync(path)}
if(import.meta.main){
 try{
  const {positionals,values:v}=parseArgs({allowPositionals:true,options:{'journal-dir':{type:'string'},'archive-dir':{type:'string'},'stream-id':{type:'string'},mode:{type:'string'},'previous-kind':{type:'string'},'previous-sequence':{type:'string'},'previous-sha256':{type:'string'},'previous-archive':{type:'string'},'previous-snapshot':{type:'string'},'genesis-confirmed':{type:'boolean'},'latest-sequence':{type:'string'},'latest-sha256':{type:'string'},'chunk-target':{type:'string'}}});
  const [op]=positionals;check(positionals.length===1&&['capture','verify','restore'].includes(op)&&v['archive-dir'],'usage: capture|verify|restore --archive-dir DIR --stream-id ID --mode MODE ... (see README)');
  if(op==='capture'){
    check(v['journal-dir']&&!inside(v['journal-dir'],v['archive-dir']),'private output must be outside canonical journal');
    const opt={streamId:v['stream-id'],mode:v.mode,previous:{kind:v['previous-kind'],sequence:Number(v['previous-sequence']),sha256:v['previous-sha256']},genesisConfirmed:v['genesis-confirmed']===true,
      ...(v['previous-archive']?{previousBundle:readArchive(v['previous-archive'])}:{}),...(v['previous-snapshot']?{previousLegacyBytes:readRegular(v['previous-snapshot'])}:{}),
      ...(v['chunk-target']?{chunkTargetBytes:Number(v['chunk-target'])}:{})};
    const r=capture(v['journal-dir'],opt);writeArchive(v['archive-dir'],r.bundle);
    console.log(JSON.stringify({head:r.head,predecessor:r.manifest.previous,progress:r.manifest.progress,files:r.manifest.fileIndex.count,chunks:r.manifest.chunks.length,bytes:[...r.bundle.values()].reduce((n,b)=>n+b.length,0),admission:r.admission,latestness:'not-established',next:'save/read back each private file + head, independently CAS durable head before any effect'},null,2));
  }else{
    const b=readArchive(v['archive-dir']),head={streamId:v['stream-id'],mode:v.mode,sequence:Number(v['latest-sequence']),sha256:v['latest-sha256']};
    if(op==='verify'){const r=verifyBundle(b,head);console.log(JSON.stringify({head:r.head,files:r.files.size,externalExecutionAllowed:false,latestness:r.latestness},null,2));}
    else{check(v['journal-dir']&&!inside(v['archive-dir'],v['journal-dir'])&&!inside(v['journal-dir'],v['archive-dir']),'restore needs a separate absent journal directory');const r=restore(v['journal-dir'],b,head);console.log(JSON.stringify(r,null,2));if(!r.readyForNewScope)process.exitCode=2;}
  }
 }catch(e){console.error(e.message);process.exitCode=2}
}
