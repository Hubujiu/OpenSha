// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {resolve} from "node:path";
import {csv} from "../noname-registry/static.mjs";
import {skillPaths,CORE} from "../noname-registry/closure.mjs";
import {parseSkillObject,propertyName,compileTriggerEnvelope} from "./trigger-metadata.mjs";
import {sha} from "./ir-converter.mjs";
const [repo,matrix,out]=process.argv.slice(2);assert.ok(repo&&matrix&&out,"usage: trigger-metadata-inventory.mjs PINNED_SOURCE_GIT MATRIX_DIR OUT");
const definitionBytes=readFileSync(resolve(matrix,"definitions.csv"));
assert.equal(sha(definitionBytes),"d071ee8d300138861f5c27f0afcf30e90244689a489c836ddf32c1593b41ec08");
const expected=new Map(csv(definitionBytes.toString("utf8")).map(r=>[r.key,r]));assert.equal(expected.size,9936);
const lock=JSON.parse(readFileSync(new URL("../noname-registry/closure-manifest.json",import.meta.url)));
assert.deepEqual([...skillPaths(repo)],lock.sources.map(s=>[s.path,s.blob]));
const watched=new Set(["trigger","usable","forced","frequent","logTarget","filter","cost","check","ai","priority","firstDo","lastDo","round","direct","locked","silent","forceDie","forceOut","onremove","enable","subSkill","group","inherit","sourceSkill","derivation"]);
const literal=n=>n?.type==="Literal"?n.value:undefined;
const shape=n=>{
 if(n?.type==="Literal")return {kind:"literal",value:n.value};
 if(n?.type==="ArrayExpression")return {kind:"array",size:n.elements.length,staticStrings:n.elements.every(x=>typeof literal(x)==="string")?n.elements.map(literal):null};
 if(n?.type==="ObjectExpression")return {kind:"object",keys:n.properties.map(propertyName)};
 return {kind:n?.type??"missing"};
};
const fields=[],triggers=[],envelopes=[],held=[],defs=[];
for(const s of lock.sources){
 const bytes=execFileSync("git",["-C",repo,"show",lock.commit+":"+s.path],{maxBuffer:32*1024*1024,env:{...process.env,GIT_NO_LAZY_FETCH:"1"}});
 assert.equal(sha(bytes),s.sha256);
 const source=bytes.toString("utf8"),core=s.path===CORE,pack=core?"core":s.path.split("/")[3],obj=parseSkillObject(source,{core});
 function scan(p,id,parent=null){
  const qualified=pack+"/"+id,definitionLine=p.loc.start.line,propertySha256=sha(source.slice(p.start,p.end)),key=qualified+"@"+s.path+":"+definitionLine+":"+propertySha256;
  const old=expected.get(key);assert.ok(old&&old.parent===(parent??"")&&old.blob===s.blob&&old.path===s.path,"definition drift "+key);expected.delete(key);
  const scope=core?"core":parent?"nested":"top",pin={path:s.path,blob:s.blob,qualified,parent,key,definitionLine,propertySha256,line:definitionLine,column:p.loc.start.column+1,endLine:p.loc.end.line,endColumn:p.loc.end.column+1,sha256:propertySha256};
  defs.push({key,qualified,scope,pin});
  if(p.value?.type!=="ObjectExpression")return;
  let target=false;
  for(const q of p.value.properties){
   const field=propertyName(q);if(watched.has(field)){
    fields.push({key,qualified,scope,field,shape:shape(q.value),source:{path:s.path,blob:s.blob,line:q.loc.start.line,column:q.loc.start.column+1,sha256:sha(source.slice(q.start,q.end))}});
   }
   if(field==="trigger"){
    const t=q.value;
    if(t?.type!=="ObjectExpression"){triggers.push({key,qualified,scope,role:null,event:null,shape:"dynamic-trigger",source:{path:s.path,blob:s.blob,line:q.loc.start.line,sha256:sha(source.slice(q.start,q.end))}});continue;}
    const known=t.properties.length===1&&propertyName(t.properties[0])!==null&&typeof literal(t.properties[0].value)==="string";
    for(const entry of t.properties){
     const role=propertyName(entry),v=entry.value,value=literal(v),events=typeof value==="string"?[value]:v?.type==="ArrayExpression"?v.elements.map(x=>typeof literal(x)==="string"?literal(x):null):[null];
     for(const event of events.length?events:[null]){
      const kind=role===null||event===null?"dynamic":known?"single-literal":v?.type==="ArrayExpression"?"literal-array-or-mixed":"multi-role-literal";
      triggers.push({key,qualified,scope,role,event,shape:kind,source:{path:s.path,blob:s.blob,line:entry.loc.start.line,column:entry.loc.start.column+1,sha256:sha(source.slice(entry.start,entry.end))}});
      if(role==="global"&&event==="dying"||role==="source"&&event==="damageSource")target=true;
     }
    }
   }
   if(field==="subSkill"&&q.value?.type==="ObjectExpression")for(const c of q.value.properties){const k=propertyName(c);if(typeof k==="string"||typeof k==="number")scan(c,id+"_"+k,key);}
  }
  if(target){
   try{envelopes.push(compileTriggerEnvelope({source,property:p,id,pin}));}
   catch(e){held.push({key,qualified,scope,pin,reason:String(e.message)});}
  }
 }
 for(const p of obj.properties){const id=propertyName(p);if(core&&id==="global"&&p.value?.type==="ArrayExpression")continue;if(typeof id==="string"||typeof id==="number")scan(p,String(id));}
}
assert.equal(expected.size,0);assert.equal(defs.length,9936);
const agg=(rows,identify)=>{const m=new Map();for(const r of rows){const k=identify(r);if(!m.has(k))m.set(k,{key:k,occurrences:0,defs:new Set(),scopes:{top:new Set(),nested:new Set(),core:new Set()}});const a=m.get(k);a.occurrences++;a.defs.add(r.key);a.scopes[r.scope].add(r.key);}return [...m.values()].map(a=>({key:a.key,occurrences:a.occurrences,uniqueDefinitions:a.defs.size,top:a.scopes.top.size,nested:a.scopes.nested.size,core:a.scopes.core.size})).sort((a,b)=>b.occurrences-a.occurrences||a.key.localeCompare(b.key));};
const fieldFrequency=agg(fields,r=>r.field),fieldShapeFrequency=agg(fields,r=>r.field+":"+JSON.stringify(r.shape)),triggerPairFrequency=agg(triggers,r=>(r.role??"<dynamic>")+":"+(r.event??"<dynamic>")+":"+r.shape);
const summary={schema:"opensha/noname-trigger-metadata-inventory/1",upstream:{commit:lock.commit,tree:lock.tree},definitions:defs.length,fieldOccurrences:fields.length,triggerReferences:triggers.length,fieldFrequency,fieldShapeFrequency,triggerPairFrequency,targetMetadataDefinitions:envelopes.length+held.length,metadataShapeAccepted:envelopes.length,bodyShapeAccepted:envelopes.filter(x=>x.bodyShapeAccepted).length,admitted:0,productionEligible:0,heldReasons:agg(held,r=>r.reason),scope:"Static printed metadata declarations and exact source property pins; actor/event names, usage, frequent, logTarget source contracts only. No source runtime or native admission."};
mkdirSync(out,{recursive:true});
for(const [name,value] of Object.entries({"metadata-fields.json":fields,"trigger-references.json":triggers,"trigger-envelopes.json":envelopes,"trigger-held.json":held,"trigger-metadata-summary.json":summary}))writeFileSync(resolve(out,name),JSON.stringify(value,null,2)+"\n");
console.log("TRIGGER_METADATA_SUMMARY "+JSON.stringify({...summary,fieldShapeFrequency:undefined,triggerPairFrequency:undefined,heldReasons:summary.heldReasons.slice(0,20)}));
for(const x of triggerPairFrequency.slice(0,30))console.log("TRIGGER_PAIR "+JSON.stringify(x));
for(const e of envelopes)console.log("TRIGGER_ENVELOPE "+JSON.stringify({qualified:e.source.qualified,key:e.source.key,trigger:e.trigger,activation:e.activation,filter:e.filter,usage:e.usage,log:e.log,bodyShapeAccepted:e.bodyShapeAccepted,bodyBlocker:e.bodyBlocker,admitted:e.admitted}));
