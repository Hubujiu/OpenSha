import {readFileSync} from 'node:fs';
import {resolve,isAbsolute,relative,sep} from 'node:path';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {loadSkills,compile,fieldPolicy,sha} from './ir-converter.mjs';
const exact=/^[a-f0-9]{40}$/;
const need=(v,m)=>{if(!v)throw Error(m)};
export const gitBlob=bytes=>createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
const key=p=>p.type==='Property'&&!p.computed?(p.key.name??p.key.value):null;
function staticStrings(n){if(n?.type==='Literal'&&typeof n.value==='string')return [n.value];if(n?.type==='ArrayExpression'&&n.elements.every(x=>x?.type==='Literal'&&typeof x.value==='string'))return n.elements.map(x=>x.value);return null}
function literal(n){if(n?.type==='Literal')return n.value;return null}
function fieldShape(k,n){
 if(['group','inherit','sourceSkill','derivation','enable'].includes(k))return {staticStrings:staticStrings(n)};
 if(k==='trigger'&&n.type==='ObjectExpression'){const values={};for(const p of n.properties){const name=key(p);if(name===null||Object.hasOwn(values,name))return {dynamic:true};values[name]=staticStrings(p.value)}return {actors:values}}
 if(['frequent','forced','direct','preHidden','locked','usable','selectTarget'].includes(k))return {literal:literal(n)};
 return {nodeType:n.type};
}
function pathOK(x){return typeof x==='string'&&/^apps\/core\/character\/[A-Za-z0-9_]+\/(?:skill\.js|skill\/[A-Za-z0-9_]+\.js)$/.test(x)}
export function readCorpus(root,lock){
 need(lock?.schema==='opensha-noname-input-lock/1'&&lock.upstream==='libnoname/noname'&&exact.test(lock.commit)&&exact.test(lock.tree)&&Array.isArray(lock.files)&&lock.files.length>0,'invalid source lock');
 const seen=new Set(),items=[],loadErrors=[];
 for(const f of lock.files){
  need(pathOK(f.path)&&exact.test(f.blob)&&!seen.has(f.path),'invalid/duplicate source path');seen.add(f.path);
  const file=resolve(root,f.path),r=relative(resolve(root),file);need(!isAbsolute(r)&&!r.startsWith('..'+sep),'path escape');
  const bytes=readFileSync(file);need(gitBlob(bytes)===f.blob,'upstream blob mismatch '+f.path);
  const pack=f.path.split('/')[3];let loaded;
  try{loaded=loadSkills(file)}catch(e){loadErrors.push({file:f.path,error:e.message});continue}
  for(const[id,prop]of loaded.entries)items.push({pack,id,prop,loaded,source:{path:f.path,blob:f.blob}});
 }
 return {items,loadErrors};
}
export function normalizeCorpus(root,lock,{emitIR=false}={}){
 const start=performance.now(),{items,loadErrors}=readCorpus(root,lock),nodes=[],fields={},unsupportedFields={},reasons={},byId=new Map(),topAccepted=[],nestedAccepted=[],parseHolds=[],behaviorCalls={},behaviorSyntax={};
 const bump=(m,k)=>m[k]=(m[k]??0)+1;
 function visit(x,parent=null){
  const {id,pack,prop,loaded,source}=x;const qualified=pack+'/'+id,fieldsHere=[],refs=[],blocked=[],callsHere=new Set(),syntaxHere=new Set();
  function walk(n){if(!n||typeof n!=='object')return;if(n.type)syntaxHere.add(n.type);if(n.type==='CallExpression'){const c=n.callee;callsHere.add(c.type==='MemberExpression'?(c.computed?'computed-call':c.property.name):c.type==='Identifier'?c.name:c.type)}for(const [k,v]of Object.entries(n)){if(['loc','start','end'].includes(k))continue;if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==='object')walk(v)}}let childProps=[];
  if(prop.value?.type!=='ObjectExpression'){blocked.push('dynamic-definition');parseHolds.push(qualified)}
  else for(const p of prop.value.properties){
   const k=key(p);if(k===null){blocked.push('dynamic-property');bump(unsupportedFields,'dynamic-property');continue}
   const policy=fieldPolicy(k);bump(fields,k);if(policy==='unsupported-field'||policy==='dependency-needs-resolution'){bump(unsupportedFields,k);blocked.push(k)}
   const shape=fieldShape(k,p.value);if(!['subSkill'].includes(k)&&policy!=='presentation-or-ai-preserved')walk(p.value);
   fieldsHere.push({field:k,policy,sha256:sha(loaded.source.slice(p.start,p.end)),...shape});
   if(['group','inherit','sourceSkill','derivation'].includes(k)){const ids=staticStrings(p.value);if(ids)refs.push(...ids.map(target=>({kind:k,target})));else blocked.push('dynamic-reference:'+k)}
   if(k==='subSkill'){
    if(p.value.type!=='ObjectExpression'){blocked.push('dynamic-subSkill');continue}
    childProps=p.value.properties;
   }
  }
  let syntax=null,reason=null;
  try{syntax=compile({source:loaded.source,entries:new Map([[id,prop]])},id);(parent?nestedAccepted:topAccepted).push(qualified)}catch(e){reason=e.message;bump(reasons,reason)}
  for(const x of callsHere)bump(behaviorCalls,x);for(const x of syntaxHere)bump(behaviorSyntax,x);
  const node={qualified,id,pack,parent,source:{...source,sha256:sha(loaded.source.slice(prop.start,prop.end))},fields:fieldsHere,refs,blocked:[...new Set(blocked)],syntaxAccepted:!!syntax,syntaxBlocker:reason,productionEligible:false};
  if(emitIR&&syntax)node.ir=syntax;
  nodes.push(node);if(!byId.has(id))byId.set(id,[]);byId.get(id).push(node);
  for(const p of childProps){const child=key(p);if(child===null){node.blocked.push('dynamic-subSkill-property');continue}const childId=id+'_'+child;node.refs.push({kind:'subSkill',target:childId});visit({...x,id:childId,prop:p},qualified)}
 }
 for(const x of items)visit(x);
 const resolution={resolved:0,missing:0,ambiguous:0};
 for(const node of nodes)for(const ref of node.refs){const candidates=byId.get(ref.target)??[];ref.candidates=candidates.map(n=>({qualified:n.qualified,source:n.source}));ref.status=candidates.length===1?'resolved':candidates.length?'ambiguous':'missing';bump(resolution,ref.status)}
 const sorted=m=>Object.entries(m).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]));
 return {schema:'opensha-noname-coverage/1',source:{upstream:lock.upstream,commit:lock.commit,tree:lock.tree,files:lock.files.length},topLevel:items.length,nested:nodes.length-items.length,topSyntaxAccepted:topAccepted.length,nestedSyntaxAccepted:nestedAccepted.length,topAccepted,nestedAccepted,allFieldOccurrences:sorted(fields),allUnsupportedFieldOccurrences:sorted(unsupportedFields),firstSyntaxBlockers:sorted(reasons),allBehaviorCallSkillCounts:sorted(behaviorCalls),allBehaviorSyntaxSkillCounts:sorted(behaviorSyntax),dependencyResolution:resolution,loadErrors,parseHolds,elapsedMs:performance.now()-start,productionEligible:0,qualification:'source shape and provenance only; no inheritance execution, AI/UI, scheduler, kernel or hero completion',nodes};
}
