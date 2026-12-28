// SPDX-License-Identifier: GPL-3.0-only
// Exact source range verification for a deliberately narrow set of high-leverage call shapes.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {resolve} from "node:path";
import {parse} from "acorn";
import {csv} from "./static.mjs";
import {collectFile,skillPaths} from "./closure.mjs";
const [repo,matrix,output]=process.argv.slice(2);assert.ok(repo&&matrix&&output);
const hash=s=>createHash("sha256").update(s).digest("hex");
const actualMatrix=readFileSync(resolve(matrix,"occurrences.csv"));assert.equal(hash(actualMatrix),"e5a5267d5f0090e83c55f3fd055a65556e5c883c849212facaa814ca33845a30");
const all=csv(actualMatrix.toString("utf8"));assert.equal(all.length,297515);
const target=new Set(["player.draw","player.loseHp","player.recover","player.damage","player.loseMaxHp","player.insertPhase","player.countCards","player.getCards","player.chooseBool","player.chooseTarget","get.owner","get.position","get.type","get.type2"]);
const qualified=new Set(["named-root","named-parameter","const-alias"]),selected=all.filter(r=>r.access==="call"&&qualified.has(r.qualification)&&target.has(r.api));
const byPath=new Map();
for(const r of selected){if(!byPath.has(r.path))byPath.set(r.path,[]);byPath.get(r.path).push(r);}
const manifest=JSON.parse(readFileSync(new URL("./closure-manifest.json",import.meta.url)));assert.deepEqual([...skillPaths(repo)],manifest.sources.map(s=>[s.path,s.blob]));
const result=[],closureNodes=[];
const children=n=>Object.entries(n).filter(([k])=>!["loc","start","end","raw"].includes(k)).flatMap(([,v])=>Array.isArray(v)?v.filter(x=>x?.type):v?.type?[v]:[]);
const position=n=>[n.loc.start.line,n.loc.start.column+1,n.loc.end.line,n.loc.end.column+1].join(":");
const expectedPosition=r=>[r.line,r.column,r.endLine,r.endColumn].join(":");
const literal=n=>n?.type==="Literal"&&(typeof n.value==="number"||typeof n.value==="string"||typeof n.value==="boolean"||n.value===null)?n.value:undefined;
const describe=(n,txt)=>{const v=literal(n);return v===undefined?{kind:n.type,sha256:hash(txt.slice(n.start,n.end))}:typeof v==="string"?{kind:"string",value:/^[hejxs]{1,5}$/.test(v)?v:null,sha256:hash(v)}:{kind:v===null?"null":typeof v,value:v};};
for(const source of manifest.sources){
 const buf=execFileSync("git",["-C",repo,"show",manifest.commit+":"+source.path],{maxBuffer:32*1024*1024,env:{...process.env,GIT_NO_LAZY_FETCH:"1"}});
 assert.equal(hash(buf),source.sha256);const text=buf.toString("utf8");
 // Exact original closure identity and references, same lock and algorithm as the frozen registry, no game execution.
 const closure=collectFile(source.path,text,source.blob);closureNodes.push(...closure.nodes);
 const rows=byPath.get(source.path);if(!rows)continue;
 const remaining=new Map(rows.map(r=>[expectedPosition(r),r]));assert.equal(remaining.size,rows.length,"duplicate exact call range "+source.path);
 const ast=parse(text,{sourceType:"module",ecmaVersion:"latest",locations:true}),parents=new WeakMap(),calls=[];
 function visit(n,p=null){if(p)parents.set(n,p);if(n.type==="CallExpression"&&n.callee.type==="MemberExpression")calls.push(n);for(const c of children(n))visit(c,n);}
 visit(ast);
 for(const call of calls){
  const r=remaining.get(position(call.callee));if(!r)continue;remaining.delete(position(call.callee));
  assert.equal(r.blob,source.blob);
  const receiver=call.callee.object,actualReceiver=receiver.type==="Identifier"?receiver.name:receiver.type;
  const chain=[];let outer=call;
  while(parents.get(outer)?.type==="MemberExpression"&&parents.get(outer).object===outer){
   const m=parents.get(outer),p=parents.get(m);if(p?.type!=="CallExpression"||p.callee!==m)break;
   const prop=m.computed?literal(m.property):m.property.name;
   chain.push({method:prop??null,args:p.arguments.map(n=>describe(n,text)),sha256:hash(text.slice(p.start,p.end))});outer=p;
  }
  const parent=parents.get(outer),awaited=parent?.type==="AwaitExpression",args=call.arguments.map(n=>describe(n,text));
  let classification="other-shape",potential="none",hold="source context, actor ownership and complete dependency closure required";
  const n=literal(call.arguments[0]),plain=actualReceiver===r.api.split(".")[0]&&r.qualification!=="const-alias";
  if(["player.draw","player.loseHp","player.recover","player.damage","player.loseMaxHp","player.insertPhase"].includes(r.api)){
   classification=call.arguments.length===0?"omitted":call.arguments.length===1&&typeof n==="number"&&Number.isSafeInteger(n)?"explicit-integer":call.arguments.length>1?"multiple-args":"dynamic-arg";
   if(["player.recover","player.damage","player.loseMaxHp"].includes(r.api)&&plain&&call.arguments.length===1&&[1,2].includes(n)&&chain.length===0)potential="explicit-1-or-2-conditional-context-hold";
   if(["player.draw","player.loseHp"].includes(r.api)&&plain&&call.arguments.length===1&&[1,2].includes(n)&&chain.length===0){
    potential="literal-1-or-2-operation";if(awaited&&r.role==="content")potential="awaited-content-literal-1-or-2";
   }
  }else if(["player.countCards","player.getCards"].includes(r.api)){
   classification=call.arguments.length===0?"omitted":call.arguments.length===1&&typeof n==="string"?"literal-zone-unfiltered":call.arguments.length>1?"filtered-or-extra":"dynamic-zone";
   if(plain&&call.arguments.length===1&&typeof n==="string"&&/^[hej]+$/.test(n)&&chain.length===0)potential="unfiltered-hej-zone";
  }else if(["player.chooseBool","player.chooseTarget"].includes(r.api)){
   classification=call.arguments.length===0?"omitted":call.arguments.length===1&&typeof n==="string"?"single-literal-prompt":call.arguments.length>1?"multiple-args":"dynamic-arg";
   if(r.api==="player.chooseBool"&&plain&&(call.arguments.length===0||call.arguments.length===1&&typeof n==="string")&&chain.every(c=>["forResult","forResultBool"].includes(c.method)&&c.args.length===0))potential="simple-bool-shape-bridge-hold";
  }else{
   classification=call.arguments.length===1?"single-untyped-argument":call.arguments.length===2&&literal(call.arguments[1])===false?"explicit-false-second":"other-overload";
   if(plain&&["get.type","get.type2"].includes(r.api)&&call.arguments.length===2&&literal(call.arguments[1])===false&&chain.length===0)potential="raw-card-type-shape-physical-visibility-hold";
  }
  result.push({...r,occurrenceId:hash([r.key,r.role,r.path,r.blob,position(call.callee),hash(text.slice(call.callee.start,call.callee.end))].join("\0")),calleeSha256:hash(text.slice(call.callee.start,call.callee.end)),callSha256:hash(text.slice(call.start,call.end)),callRange:position(call),receiver:actualReceiver,argCount:args.length,args,chain,awaited,parent:parent?.type??null,classification,potential,hold});
 }
 assert.equal(remaining.size,0,"exact selected source ranges missing "+source.path);
}
assert.equal(result.length,selected.length);assert.equal(new Set(result.map(r=>r.occurrenceId)).size,result.length);assert.equal(closureNodes.length,9936);
const byKey=new Map(closureNodes.map(n=>[n.key,n])),byId=new Map();
for(const n of closureNodes){if(!byId.has(n.id))byId.set(n.id,[]);byId.get(n.id).push(n);}
const root=n=>n.parent?root(byKey.get(n.parent)):n;
const rootCandidates=new Map();
for(const r of result.filter(x=>x.potential==="awaited-content-literal-1-or-2")){
 const n=root(byKey.get(r.key));if(!rootCandidates.has(n.key))rootCandidates.set(n.key,[]);
 rootCandidates.get(n.key).push(r);
}
const perDef=new Map();
for(const r of all){if(!perDef.has(r.key))perDef.set(r.key,[]);perDef.get(r.key).push(r);}
const provenShape=new Map(result.filter(r=>r.potential==="awaited-content-literal-1-or-2").map(r=>[[r.key,r.path,r.line,r.column,r.endLine,r.endColumn,r.api].join("\0"),r]));
const shortlist=[];
for(const [key,matches] of rootCandidates){
 const todo=[key],seen=new Set(),issues=new Set();
 while(todo.length){const k=todo.pop();if(seen.has(k))continue;seen.add(k);const n=byKey.get(k);if(!n){issues.add("missing");continue;}
  if(n.unknown.length)issues.add("closure-dynamic-reference");
  if(n.core)issues.add("core-specialist");
  for(const ref of n.references){
   const targets=ref.declaredKey?[byKey.get(ref.declaredKey)]:byId.get(ref.target)??[];
   if(targets.length!==1)issues.add(targets.length?"ambiguous-reference":"missing-reference");
   for(const t of targets)if(t)todo.push(t.key);
  }
 }
 const references=[...seen].flatMap(k=>perDef.get(k)??[]);
 const unmatchedCalls=references.filter(r=>r.access==="call"&&!provenShape.has([r.key,r.path,r.line,r.column,r.endLine,r.endColumn,r.api].join("\0")));
 const unresolved=references.filter(r=>["unknown-receiver","dynamic-member","derived-receiver"].includes(r.qualification));
 const rawWrites=references.filter(r=>["write","read-write","delete"].includes(r.access));
 const nontrivialRead=references.filter(r=>r.access==="read"&&!["player.draw","player.loseHp"].includes(r.api));
 const exactCalls=references.filter(r=>r.access==="call"&&provenShape.has([r.key,r.path,r.line,r.column,r.endLine,r.endColumn,r.api].join("\0")));
 shortlist.push({key,qualified:byKey.get(key).qualified,source:byKey.get(key).source,closureDefinitions:seen.size,closureIssues:[...issues].sort(),matchingRootOccurrences:matches.map(r=>r.occurrenceId),matchingCalls:exactCalls.length,unmatchedCalls:unmatchedCalls.length,unresolved:unresolved.length,rawWrites:rawWrites.length,otherReads:nontrivialRead.length,unmappedCallExamples:[...new Set(unmatchedCalls.map(r=>r.api))].slice(0,12),dependencies:[...seen].sort(),state:unmatchedCalls.length||unresolved.length||rawWrites.length||issues.size||nontrivialRead.length?"held-other-dependencies":"shape-only-candidate-context-unproven"});
}
shortlist.sort((a,b)=>a.closureIssues.length-b.closureIssues.length||a.unmatchedCalls-b.unmatchedCalls||a.unresolved-b.unresolved||a.rawWrites-b.rawWrites||a.otherReads-b.otherReads||a.closureDefinitions-b.closureDefinitions||a.key.localeCompare(b.key));
const groups=new Map();
for(const r of result){const k=[r.api,r.classification,r.potential,r.role].join("\0");if(!groups.has(k))groups.set(k,{api:r.api,classification:r.classification,potential:r.potential,role:r.role,occurrences:0,defs:new Set()});const g=groups.get(k);g.occurrences++;g.defs.add(r.key);}
const summary={schema:"opensha/noname-narrow-call-shape-inventory/1",sourceArtifact:18019734860,sourceMatrixSha256:hash(actualMatrix),upstream:manifest.commit,definitions:closureNodes.length,selectedOccurrences:result.length,shapeCounts:[...groups.values()].map(g=>({...g,uniqueDefinitions:g.defs.size,defs:undefined})).sort((a,b)=>a.api.localeCompare(b.api)||a.role.localeCompare(b.role)||a.classification.localeCompare(b.classification)),perApi:[...target].map(api=>{const rows=result.filter(r=>r.api===api);return {api,occurrences:rows.length,uniqueDefinitions:new Set(rows.map(r=>r.key)).size,shapes:[...new Set(rows.map(r=>r.potential))].map(potential=>{const rr=rows.filter(r=>r.potential===potential);return {potential,occurrences:rr.length,uniqueDefinitions:new Set(rr.map(r=>r.key)).size};})};}),rootCandidates:shortlist.length,shapeOnlyContextHeld:shortlist.filter(x=>x.state==="shape-only-candidate-context-unproven").length,completeAccepted:0,topCandidates:shortlist.slice(0,20),scope:"Exact original call/callee span and SHA256, AST argument shape and chain. Literal candidate is not actual actor/source/trigger semantics, entire source skill or native proof. Dependency references conservative; all shape-only candidates still context held."};
mkdirSync(output,{recursive:true});
writeFileSync(resolve(output,"call-shapes.json"),JSON.stringify(result,null,2)+"\n");
writeFileSync(resolve(output,"shape-closure-candidates.json"),JSON.stringify(shortlist,null,2)+"\n");
writeFileSync(resolve(output,"shape-summary.json"),JSON.stringify(summary,null,2)+"\n");
console.log("NARROW_SHAPE_SUMMARY "+JSON.stringify({...summary,shapeCounts:undefined,topCandidates:undefined}));
for(const r of shortlist.slice(0,12))console.log("SHAPE_CANDIDATE "+JSON.stringify({qualified:r.qualified,key:r.key,closureDefinitions:r.closureDefinitions,closureIssues:r.closureIssues,matchingCalls:r.matchingCalls,unmatchedCalls:r.unmatchedCalls,unresolved:r.unresolved,rawWrites:r.rawWrites,otherReads:r.otherReads,state:r.state}));
