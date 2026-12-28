// Offline/private note transport. Never performs a live latest-pointer write.
import {pack,verifyBundle,sha,checkProgress} from './index.mjs';
import {verify as legacyVerify,restore as legacyRestore} from '../hero-dispatch-executor/snapshot.mjs';
const schema='opensha.private-note-transport/1', partBytes=32000, maxNote=45000, maxFile=512*1024*1024;
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const requireIt=(x,msg)=>{if(!x)throw Error(msg)};
const json=x=>Buffer.from(JSON.stringify(x,null,2)+'\n');
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const key=d=>'objects/'+d;
const decode=(s,d)=>{requireIt(typeof s==='string'&&s.length<=maxNote,'missing/oversized note');const b=Buffer.from(s,'base64');requireIt(b.toString('base64')===s&&sha(b)===d,'note digest/base64 mismatch');return b};
const validSource=x=>x&&Number.isSafeInteger(x.sequence)&&x.sequence>0&&digest(x.legacySha256)&&typeof x.streamId==='string'&&['coordination','simulation'].includes(x.mode);
const validPointer=x=>validSource(x)&&digest(x.rootSha256);
const allowed=n=>n==='head.json'||n==='manifest.json'||/^chunk-[0-9]{5}-[a-f0-9]{12}\.gz$/.test(n);
function canonicalLegacy(files,order){
 requireIt(Array.isArray(order)&&order.length===files.size&&new Set(order).size===files.size&&order.every(n=>files.has(n)),'legacy order invalid');
 return json({schema:'opensha.dispatch-private-snapshot/1',files:order.map(name=>{const b=files.get(name);return {name,sha256:sha(b),size:b.length,base64:b.toString('base64')}})});
}
function parts(bytes,objects){
 requireIt(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=maxFile,'transport file bounds');
 const hashes=[]; for(let i=0;i<bytes.length;i+=partBytes){const b=bytes.subarray(i,i+partBytes),hash=sha(b);objects.set(key(hash),b.toString('base64'));hashes.push(hash)}
 return {bytes:bytes.length,sha256:sha(bytes),parts:hashes};
}
function sourceOf(p){return {sequence:p.sequence,legacySha256:p.legacySha256,streamId:p.streamId,mode:p.mode}}
function validatePrior(source,prior){
 if(prior===null)return;
 requireIt(validPointer(prior)&&prior.streamId===source.streamId&&prior.mode===source.mode&&prior.sequence<source.sequence,'wrong prior stream or non-increasing sequence');
}
export function prepareTransport(legacyBytes,source,{prior=null,previousLegacyBytes=null,chunkTargetBytes=32768}={}){
 requireIt(validSource(source)&&Buffer.isBuffer(legacyBytes),'explicit trusted source required');
 validatePrior(source,prior);
 const original=legacyVerify(legacyBytes,source.legacySha256),order=[...original.keys()];
 requireIt(canonicalLegacy(original,order).equals(legacyBytes),'unsupported noncanonical #77 bytes; retain original snapshot');
 if(prior){requireIt(Buffer.isBuffer(previousLegacyBytes),'previous exact legacy snapshot required');checkProgress(legacyVerify(previousLegacyBytes,prior.legacySha256),original)}
 else requireIt(previousLegacyBytes===null,'unexpected predecessor bytes');
 const p=pack(original,{streamId:source.streamId,mode:source.mode,previous:{kind:'legacy',sequence:source.sequence,sha256:source.legacySha256},previousLegacyBytes:legacyBytes,chunkTargetBytes});
 const objects=new Map(),entries=[...p.bundle].sort(([a],[b])=>a.localeCompare(b)).map(([name,b])=>({name,...parts(b,objects)}));
 const sortedOrder=[...order].sort();
 const manifest=json({schema,source:sourceOf(source),prior,chunkHead:p.head,legacyOrder:order.every((n,i)=>n===sortedOrder[i])?null:order,entries});
 const descriptor=parts(manifest,objects);
 const root=json({schema,source:sourceOf(source),prior,manifest:descriptor});
 requireIt(root.length<=partBytes,'root index exceeds bounded single note');const rootSha256=sha(root);objects.set(key(rootSha256),root.toString('base64'));
 return {pointer:{...sourceOf(source),rootSha256},expectedPrevious:prior,objects,externalExecutionAllowed:false,sideEffectPerformed:false};
}
// Adapter read returns string or null only for a confirmed absence; unknown is error.
// create must not replace an existing note. The caller provides serialized single-writer access.
export async function stageTransport(plan,adapter){
 let reads=0,creates=0,reused=0,writtenChars=0;
 requireIt(validPointer(plan.pointer)&&plan.objects instanceof Map,'invalid staging plan');
 const rootKey=key(plan.pointer.rootSha256);requireIt(plan.objects.has(rootKey),'missing plan root');
 const referenced=new Set();
 await recoverTransport(plan.pointer,{read:async k=>{referenced.add(k);return plan.objects.get(k)??null}},{expectedPrevious:plan.expectedPrevious});
 requireIt(referenced.size===plan.objects.size&&[...plan.objects.keys()].every(k=>referenced.has(k)),'unreferenced object in staging plan');
 for(const [k,s] of [...plan.objects].sort(([a],[b])=>a===rootKey?1:b===rootKey?-1:a.localeCompare(b))){
  requireIt(k.startsWith('objects/')&&digest(k.slice(8)),'invalid address');decode(s,k.slice(8));
  const prior=await adapter.read(k);reads++;
  if(prior!==null){requireIt(prior===s,'existing addressed content differs; stop');reused++;continue}
  await adapter.create(k,s);creates++;writtenChars+=s.length;
  const got=await adapter.read(k);reads++;requireIt(got===s,'uncertain write/readback; stop');
 }
 return {reads,creates,reused,writtenChars,externalExecutionAllowed:false,latestPointerWritten:false};
}
async function getParts(d,adapter){
 requireIt(d&&Number.isSafeInteger(d.bytes)&&d.bytes>0&&d.bytes<=maxFile&&digest(d.sha256)&&Array.isArray(d.parts)&&d.parts.length===Math.ceil(d.bytes/partBytes)&&d.parts.every(digest),'invalid part descriptor');
 const chunks=[];for(let i=0;i<d.parts.length;i++){const h=d.parts[i],b=decode(await adapter.read(key(h)),h);requireIt(b.length===Math.min(partBytes,d.bytes-i*partBytes),'wrong part size');chunks.push(b)}
 const b=Buffer.concat(chunks);requireIt(sha(b)===d.sha256,'assembled digest mismatch');return b;
}
export async function recoverTransport(pointer,adapter,{expectedPrevious}={}){
 requireIt(validPointer(pointer),'independently trusted exact pointer required');
 const root=JSON.parse(decode(await adapter.read(key(pointer.rootSha256)),pointer.rootSha256));
 requireIt(root.schema===schema&&eq(root.source,sourceOf(pointer))&&Object.hasOwn(root,'prior'),'root source mismatch');
 validatePrior(root.source,root.prior);
 if(expectedPrevious!==undefined)requireIt(eq(root.prior,expectedPrevious),'previous pointer mismatch');
 const m=JSON.parse(await getParts(root.manifest,adapter));
 requireIt(m.schema===schema&&eq(m.source,root.source)&&eq(m.prior,root.prior)&&Array.isArray(m.entries)&&m.entries.length<=12002,'manifest mismatch');
 const bundle=new Map();let total=0;
 for(const e of m.entries){requireIt(allowed(e.name)&&!bundle.has(e.name),'extra/duplicate archive entry');total+=e.bytes;requireIt(Number.isSafeInteger(total)&&total<=maxFile,'transport total exceeds bound');bundle.set(e.name,await getParts(e,adapter))}
 const h=m.chunkHead;
 requireIt(h?.streamId===pointer.streamId&&h.mode===pointer.mode&&h.sequence===pointer.sequence+1,'chunk head source mismatch');
 const checked=verifyBundle(bundle,h);requireIt(checked.manifest.previous.kind==='legacy'&&checked.manifest.previous.sequence===pointer.sequence&&checked.manifest.previous.sha256===pointer.legacySha256,'chunk legacy anchor mismatch');
 const bytes=canonicalLegacy(checked.files,m.legacyOrder===null?[...checked.files.keys()].sort():m.legacyOrder);
 legacyVerify(bytes,pointer.legacySha256);
 return {bytes,files:checked.files,source:root.source,previous:root.prior,externalExecutionAllowed:false};
}
export async function restoreTransport(directory,pointer,adapter,options){
 const v=await recoverTransport(pointer,adapter,options);return legacyRestore(directory,v.bytes,pointer.legacySha256);
}
// The coordinator separately rereads its authoritative private pointer and compares this
// exact expected value before publishing; this function performs no service CAS.
export async function proposal(plan,adapter,observedPrevious){
 requireIt(eq(plan.expectedPrevious,observedPrevious),'latest pointer moved/unknown; stop');
 await recoverTransport(plan.pointer,adapter,{expectedPrevious:observedPrevious});
 return {expectedPrevious:observedPrevious,next:plan.pointer,requiresIndependentLatestRead:true,externalExecutionAllowed:false,latestPointerWritten:false};
}
