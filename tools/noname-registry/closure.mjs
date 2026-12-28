// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import {readFileSync,writeFileSync} from "node:fs";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {parse} from "acorn";
import {PIN,TREE,sha256,importRegistry} from "./import.mjs";
import {key as rawKey,value,walk} from "./static.mjs";
export const CORE="apps/core/noname/library/skill.js";
const pathPattern=/^apps\/core\/character\/[A-Za-z0-9_-]+\/skill(?:\.js|\/[A-Za-z0-9_-]+\.js)$/;
const key=p=>{const k=rawKey(p);return typeof k==="number"?String(k):k;};
const ordered=(a,b)=>a<b?-1:a>b?1:0;
const blobHash=b=>createHash("sha1").update("blob "+b.length+"\0").update(b).digest("hex");
export function skillPaths(repo){
 const git=(...args)=>execFileSync("git",["-C",repo,...args],{encoding:"utf8",maxBuffer:32*1024*1024}).trim();
 assert.equal(git("rev-parse",PIN+"^{tree}"),TREE);
 return new Map(git("ls-tree","-r",PIN).split("\n").map(l=>{const [i,p]=l.split("\t");return [p,i.split(" ")[2]];}).filter(([p])=>p===CORE||pathPattern.test(p)).sort(([a],[b])=>ordered(a,b)));
}
// Receiver types are not proven: these are syntactic candidate references, including checks/removals.
const refs=new Map(Object.entries({addSkill:0,addSkills:0,addTempSkill:0,addTempSkills:0,addGlobalSkill:0,removeGlobalSkill:0,removeSkill:0,removeSkills:0,hasSkill:0,hasSkills:0,hasZhuSkill:0,addAdditionalSkill:1,addAdditionalSkills:1,removeAdditionalSkill:1,changeSkills:null,markSkill:0,unmarkSkill:0,awakenSkill:0,restoreSkill:0,disableSkill:1,enableSkill:0}));
const fields=new Set(["group","inherit","sourceSkill","global"]);
function literalRefs(n){
 const v=value(n);
 if(typeof v==="string"&&v)return [v];
 if(Array.isArray(v)&&v.every(x=>typeof x==="string"&&x))return v;
 return null;
}
const member=n=>n?.type==="MemberExpression"?n.computed?(typeof value(n.property)==="string"?value(n.property):null):n.property.name:null;
const registryMember=n=>n?.type==="MemberExpression"&&n.object?.type==="MemberExpression"&&n.object.object?.name==="lib"&&member(n.object)==="skill";
function sourcePin(p,file,text,source){return {...source,line:p.loc.start.line,propertySha256:sha256(text.slice(p.start,p.end))};}
export function collectFile(file,text,blob){
 const pack=file===CORE?"core":file.split("/")[3];
 const source={path:file,blob,sha256:sha256(text)};
 const ast=parse(text,{sourceType:"module",ecmaVersion:"latest",locations:true});
 const objects=file===CORE?ast.body.filter(x=>x.type==="ExportDefaultDeclaration").map(x=>x.declaration):ast.body.flatMap(x=>x.declarations??[]).filter(x=>x.id.name==="skills").map(x=>x.init);
 assert.equal(objects.length,1,file);
 assert.equal(objects[0].type,"ObjectExpression",file);
 const nodes=[],globals=[],fileUnknown=[];
 function parseSkill(p,id,parent){
   const pin=sourcePin(p,file,text,source),qualified=pack+"/"+id;
   const node={key:qualified+"@"+pin.path+":"+pin.line+":"+pin.propertySha256,qualified,pack,id,parent:parent?.key??null,source:pin,bodySha256:sha256(text.slice(p.value.start,p.value.end)),references:[],unknown:[],core:pack==="core"};
   nodes.push(node);
   const evidence=n=>({line:n.loc.start.line,sha256:sha256(text.slice(n.start,n.end))});
   const edge=(kind,n,targets)=>{if(targets===null)node.unknown.push({kind,...evidence(n)});else for(const target of targets)node.references.push({kind,target,...evidence(n)});};
   if(p.value.type!=="ObjectExpression"){node.unknown.push({kind:"non-object-definition",...evidence(p)});return node;}
   const seen=new Set();
   for(const q of p.value.properties){
     const k=key(q);
     if(k===null||seen.has(k))node.unknown.push({kind:"dynamic-or-duplicate-definition-property",...evidence(q)});
     seen.add(k);
     if(fields.has(k))edge(k,q,literalRefs(q.value));
     if(k==="subSkill"){
       if(q.value.type!=="ObjectExpression"){edge("subSkill",q,null);continue;}
       for(const child of q.value.properties){
         const childId=key(child);
         if(typeof childId!=="string"){edge("subSkill",child,null);continue;}
         const sub=parseSkill(child,id+"_"+childId,node);
         node.references.push({kind:"subSkill",target:sub.id,declaredKey:sub.key,...evidence(child)});
       }
       continue;
     }
     walk(q,n=>{
       if(n.type==="CallExpression"&&n.callee.type==="MemberExpression"){
         const method=member(n.callee);
         if(refs.has(method)){
           const index=refs.get(method);
           edge("call:"+method,n,index===null?null:literalRefs(n.arguments[index]));
         }
         if(method===null)node.unknown.push({kind:"computed-call",...evidence(n)});
       }
       if(registryMember(n)){
         const target=member(n);edge("lib.skill",n,target?[target]:null);
       }
       if(n.type==="AssignmentExpression"&&registryMember(n.left))node.unknown.push({kind:"dynamic-registry-write",...evidence(n)});
     });
   }
   return node;
 }
 for(const p of objects[0].properties){
   const id=key(p);
   if(file===CORE&&id==="global"&&p.value.type==="ArrayExpression"){
     globals.push({kind:"core-global-array",source:sourcePin(p,file,text,source),targets:literalRefs(p.value)});continue;
   }
   if(typeof id!=="string"){fileUnknown.push({kind:"dynamic-top-level-definition",source:sourcePin(p,file,text,source)});continue;}
   const node=parseSkill(p,id,null);
   if(id.startsWith("_"))globals.push({kind:"underscore-global-candidate",key:node.key,source:node.source});
 }
 return {nodes,globals,fileUnknown,source};
}
export function buildClosure(registry,files){
 const nodes=files.flatMap(f=>f.nodes),byKey=new Map(),byId=new Map();
 for(const n of nodes){assert.ok(!byKey.has(n.key),"duplicate source identity "+n.key);byKey.set(n.key,n);if(!byId.has(n.id))byId.set(n.id,[]);byId.get(n.id).push(n);}
 function binding(id){
   const matches=byId.get(id)??[];
   return {state:matches.length===1?"resolved":matches.length?"ambiguous":"missing",candidates:matches.map(m=>m.key).sort(ordered)};
 }
 for(const n of nodes)for(const ref of n.references)Object.assign(ref,binding(ref.target));
 const characters=registry.characters.map(c=>{
   const roots=(c.skills??[]).map(id=>({id,...binding(id)})),visited=new Set(),todo=roots.flatMap(r=>r.candidates),issues=new Set();
   if(c.skills===null)issues.add("dynamic-roster-skills");
   if(c.qualification!=="static-metadata-only")issues.add("roster-qualification-hold");
   for(const r of roots)if(r.state!=="resolved")issues.add("root-"+r.state);
   while(todo.length){const k=todo.pop();if(visited.has(k))continue;visited.add(k);const n=byKey.get(k);assert.ok(n,k);
     if(n.core)issues.add("core-specialist");
     if(n.unknown.length)issues.add("unknown-dynamic-reference");
     for(const r of n.references){if(r.state!=="resolved")issues.add("dependency-"+r.state);todo.push(...r.candidates);}
   }
   return {canonicalId:c.canonicalId,profileSource:c.source,roots,reachable:[...visited].sort(ordered),issues:[...issues].sort(ordered),staticState:issues.size?"held":"enumerated-not-proven",playability:"unimplemented-not-accepted"};
 });
 return {schema:"opensha-noname-skill-closure/1",upstream:{commit:PIN,tree:TREE},registrySha256:sha256(JSON.stringify(registry,null,2)+"\n"),scope:"Conservative syntactic references only; candidate paths include every ambiguous alternative, not runtime bindings. Runtime closure and gameplay remain unproven.",sources:files.map(f=>f.source),ambient:{state:"unknown-runtime-registration",globals:files.flatMap(f=>f.globals),unknown:files.flatMap(f=>f.fileUnknown)},nodes,characters,summary:{characters:characters.length,nodes:nodes.length,topLevel:nodes.filter(n=>n.parent===null).length,ambiguousIds:[...byId].filter(([,v])=>v.length>1).length,held:characters.filter(c=>c.staticState==="held").length,enumeratedNotProven:characters.filter(c=>c.staticState!=="held").length,accepted:0}};
}
export function generate(repo,source){
 const registry=importRegistry(repo,source),files=[];
 for(const [file,blob] of skillPaths(repo)){
   const bytes=source?readFileSync(resolve(source,file)):execFileSync("git",["-C",repo,"show",PIN+":"+file],{maxBuffer:16*1024*1024,env:{...process.env,GIT_NO_LAZY_FETCH:"1"}});
   assert.equal(blobHash(bytes),blob,file+" blob mismatch");
   files.push(collectFile(file,bytes.toString("utf8"),blob));
 }
 return buildClosure(registry,files);
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [repo,source,out]=process.argv.slice(2);assert.ok(repo&&source&&out,"usage: closure.mjs upstream-git source-directory-or-- output.json");
 const result=generate(repo,source==="-"?null:source);writeFileSync(out,JSON.stringify(result,null,2)+"\n");console.log(JSON.stringify(result.summary));
}
