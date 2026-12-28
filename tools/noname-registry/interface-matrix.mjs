// SPDX-License-Identifier: GPL-3.0-only
// Syntactic dependency inventory; never executes source skills or claims semantic equivalence.
import assert from "node:assert/strict";
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {resolve} from "node:path";
import {parse} from "acorn";
import {collectFile,skillPaths,CORE} from "./closure.mjs";
import {key as rawKey} from "./static.mjs";
const roots=new Set(["player","trigger","event","game","get","lib","_status","ui","ai"]);
const hash=(s,algorithm="sha256")=>createHash(algorithm).update(s).digest("hex");
const sort=(a,b)=>a<b?-1:a>b?1:0;
const ownKey=p=>{const k=rawKey(p);return typeof k==="number"?String(k):k};
const childNodes=n=>Object.entries(n).filter(([k])=>!["loc","start","end","raw"].includes(k)).flatMap(([,v])=>Array.isArray(v)?v.filter(x=>x?.type):v?.type?[v]:[]);
const functionNode=n=>["FunctionExpression","FunctionDeclaration","ArrowFunctionExpression"].includes(n.type);
const memberName=n=>!n.computed?n.property?.name:n.property?.type==="Literal"&&["string","number"].includes(typeof n.property.value)?String(n.property.value):null;
const bindingNames=n=>!n?[]:n.type==="Identifier"?[n.name]:n.type==="RestElement"?bindingNames(n.argument):n.type==="AssignmentPattern"?bindingNames(n.left):n.type==="ObjectPattern"?n.properties.flatMap(p=>bindingNames(p.type==="RestElement"?p.argument:p.value)):n.type==="ArrayPattern"?n.elements.flatMap(bindingNames):[];
const queryPlayer=new Set("countCards getCards getSkills hasSkill hasSkills hasZhuSkill isAlive isDead isIn isOut isDamaged isHealthy isLinked isTurnedOver isMinHandcard isMaxHandcard isMinHp isMaxHp getDamagedHp getAttackRange getHandcardLimit getHistory hasHistory getAllHistory getStat getExpansions countMark hasMark getEquip getJudge canUse canCompare inRange hasUseTarget getUseValue needsToDiscard countDiscardableCards countGainableCards getStorage getNext getPrevious isPhaseUsing".split(" "));
const writePlayer=new Set("draw drawTo recover loseHp loseMaxHp gainMaxHp damage gain lose discard give equip addJudge addToExpansion addSkill addSkills addTempSkill addTempSkills removeSkill removeSkills awakenSkill restoreSkill addAdditionalSkill addAdditionalSkills removeAdditionalSkill changeSkills markSkill unmarkSkill addMark removeMark turnOver link skip insertPhase die revive changeHp changeHujia reinit".split(" "));
const controlPlayer=new Set("chooseCard chooseTarget chooseCardTarget chooseButton chooseControl chooseBool chooseToUse chooseToRespond chooseToDiscard choosePlayerCard chooseToGive chooseToCompare chooseToMove chooseUseTarget chooseToGuanxing chooseToPlayBeatmap judge useCard respond".split(" "));
const queryGet=new Set("name suit color number type type2 subtype nature value effect attitude distance owner position translation prompt prompt2 tag info cards card player players event mode config select itemtype cnNumber skillTranslation useValue damageEffect recoverEffect".split(" "));
const controlEvent=new Set("finish cancel untrigger goto redo set getParent trigger forResult forResultBool forResultCards forResultTargets forResultControl forResultLinks then resume pause getTrigger changeToZero".split(" "));
const uiCall=new Set("log logSkill popup line line2 flashAvatar showCards throw giveAnimation drawAnimation $draw $throw $give $damage $recover markAuto unmarkAuto".split(" "));
const gameWrite=new Set("cardsDiscard cardsGotoOrdering cardsGotoSpecial cardsGotoPile removePlayer addPlayer addGlobalSkill removeGlobalSkill over".split(" "));
const gameQuery=new Set("hasPlayer countPlayer filterPlayer findPlayer getGlobalHistory getAllGlobalHistory checkGlobalHistory hasGlobalHistory players dead".split(" "));
const gameControl=new Set("createEvent delay delayx pause resume broadcast broadcastAll asyncDraw asyncDelay asyncDelayx loseAsync".split(" "));
function category(x,access){
 if(x.unknown||x.dynamic||x.derived)return "unknown";
 const r=x.root,parts=x.parts,leaf=parts.at(-1);
 if(r==="ui")return "presentation-candidate";
 if(access==="write"||access==="read-write"||access==="delete")return r==="event"||r==="trigger"?"control-write":"state-write";
 if(access==="read")return "state-read";
 if(r==="player"&&parts.length===1){
  if(queryPlayer.has(leaf))return "query-candidate";if(writePlayer.has(leaf))return "write-candidate";if(controlPlayer.has(leaf))return "control-candidate";if(uiCall.has(leaf))return "presentation-candidate";
 }
 if((r==="trigger"||r==="event")&&parts.length===1&&controlEvent.has(leaf))return "control-candidate";
 if(r==="get"&&parts.length===1&&queryGet.has(leaf))return "query-candidate";
 if(r==="game"&&parts.length===1){if(gameWrite.has(leaf))return "write-candidate";if(gameQuery.has(leaf))return "query-candidate";if(gameControl.has(leaf))return "control-candidate";if(uiCall.has(leaf))return "presentation-candidate";}
 if(r==="lib"&&parts[0]==="filter"&&parts.length===2)return "query-candidate";
 return "unknown";
}
function scanRole(prop,rootScope,emit){
 const scopeAt=new WeakMap(),parentAt=new WeakMap();
 const make=(parent,fn=false)=>({parent,fn,bindings:new Map()});
 const initial=make(rootScope,true);
 function bind(scope,name,value){const old=scope.bindings.get(name);scope.bindings.set(name,old?{kind:"ambiguous-binding"}:value);}
 function declare(scope,node,parent){
  let s=scope;
  if(functionNode(node)){if(node.type==="FunctionDeclaration"&&node.id)bind(scope,node.id.name,{kind:"function"});s=make(scope,true);for(const p of node.params)for(const name of bindingNames(p))bind(s,name,{kind:"param",plain:p.type==="Identifier"});if(node.type==="FunctionExpression"&&node.id)bind(s,node.id.name,{kind:"function"});}
  else if(["BlockStatement","CatchClause","ForStatement","ForInStatement","ForOfStatement","SwitchStatement"].includes(node.type)){s=make(scope);if(node.type==="CatchClause")for(const name of bindingNames(node.param))bind(s,name,{kind:"catch"});}
  if(node.type==="VariableDeclaration"){
   let dest=s;if(node.kind==="var")while(dest.parent&&!dest.fn)dest=dest.parent;
   for(const d of node.declarations)for(const name of bindingNames(d.id))bind(dest,name,{kind:node.kind,init:d.init,plain:d.id.type==="Identifier",at:d.start,scope:s});
  }
  if(node.type==="ClassDeclaration"&&node.id)bind(s,node.id.name,{kind:"class"});
  scopeAt.set(node,s);if(parent)parentAt.set(node,parent);
  for(const c of childNodes(node))declare(s,c,node);
 }
 declare(initial,prop,null);
 const lookup=(s,name)=>{while(s){if(s.bindings.has(name))return s.bindings.get(name);s=s.parent;}return null;};
 const unknown=(label,reason)=>({root:label,parts:[],unknown:true,dynamic:false,derived:false,provenance:reason});
 function expression(n,s,at,seen=new Set()){
  if(!n)return unknown("?","missing-receiver");
  if(n.type==="ChainExpression")return expression(n.expression,s,at,seen);
  if(n.type==="Identifier"){
   const b=lookup(s,n.name);
   if(!b)return roots.has(n.name)?{root:n.name,parts:[],unknown:false,dynamic:false,derived:false,provenance:"named-root"}:unknown(n.name,"unresolved-receiver");
   if(b.kind==="param"&&b.plain&&roots.has(n.name))return {root:n.name,parts:[],unknown:false,dynamic:false,derived:false,provenance:"named-parameter"};
   if(b.kind==="const"&&b.plain&&b.init&&b.at<at&&!seen.has(b)){
    const origin=expression(b.init,b.scope,b.at,new Set([...seen,b]));
    if(!origin.unknown&&!origin.dynamic&&!origin.derived)return {...origin,provenance:"const-alias"};
    return unknown(n.name,"unknown-const-origin");
   }
   return unknown(n.name,b.kind==="let"||b.kind==="var"?"mutable-alias-or-local":b.kind==="param"?"untyped-parameter":b.kind);
  }
  if(n.type==="ThisExpression")return unknown("this","untyped-this");
  if(n.type==="MemberExpression"){
   const a=expression(n.object,s,at,seen),name=memberName(n);
   return {...a,parts:[...a.parts,name??"[*]"],dynamic:a.dynamic||name===null};
  }
  if(n.type==="CallExpression"){
   const a=expression(n.callee,s,at,seen);
   return {...a,parts:[...a.parts,"()"],derived:true,provenance:"call-result-"+a.provenance};
  }
  return unknown(n.type,"unresolved-expression");
 }
 function row(n,x,access,extra=""){
  const api=[x.root,...x.parts].join(".");
  const qualification=x.unknown?"unknown-receiver":x.dynamic?"dynamic-member":x.derived?"derived-receiver":x.provenance;
  emit({api,root:x.root,access,category:category(x,access),qualification,line:n.loc.start.line,column:n.loc.start.column+1,endLine:n.loc.end.line,endColumn:n.loc.end.column+1,extra});
 }
 function walk(n){
  const s=scopeAt.get(n),p=parentAt.get(n);
  if(n.type==="MemberExpression"){
   let access="read";
   if(p?.type==="CallExpression"&&p.callee===n||p?.type==="NewExpression"&&p.callee===n||p?.type==="TaggedTemplateExpression"&&p.tag===n)access="call";
   else if(p?.type==="AssignmentExpression"&&p.left===n)access=p.operator==="="?"write":"read-write";
   else if(p?.type==="UpdateExpression"&&p.argument===n)access="read-write";
   else if(p?.type==="UnaryExpression"&&p.operator==="delete"&&p.argument===n)access="delete";
   else if((p?.type==="ForInStatement"||p?.type==="ForOfStatement")&&p.left===n)access="write";
   row(n,expression(n,s,n.start),access);
  }else if(["CallExpression","NewExpression","TaggedTemplateExpression"].includes(n.type)){
   const c=n.callee??n.tag;
   if(c?.type!=="MemberExpression"&&c?.type!=="ChainExpression")row(n,expression(c,s,n.start),"call","non-member-call");
  }else if(["AwaitExpression","YieldExpression"].includes(n.type)){
   emit({api:n.type==="AwaitExpression"?"syntax.await":"syntax.yield",root:"syntax",access:"control",category:"control-candidate",qualification:"syntax-only",line:n.loc.start.line,column:n.loc.start.column+1,endLine:n.loc.end.line,endColumn:n.loc.end.column+1,extra:"not-interface"});
  }else if(n.type==="VariableDeclarator"&&n.init){
   const source=expression(n.init,s,n.start);
   if(!source.unknown&&!source.derived&&roots.has(source.root)&&n.id.type!=="Identifier")row(n,{...source,unknown:true},"alias","destructuring-held");
   else if(!source.unknown&&roots.has(source.root)&&p?.kind!=="const")row(n,{...source,unknown:true},"alias","mutable-alias-held");
  }
  for(const c of childNodes(n))walk(c);
 }
 walk(prop);
}
const csv=v=>'"'+String(v??"").replaceAll('"','""')+'"';
function writeCsv(file,head,rows){writeFileSync(file,head.map(csv).join(",")+"\n"+rows.map(r=>head.map(k=>csv(r[k])).join(",")).join("\n")+"\n");}
function run(repo,out){
 const manifest=JSON.parse(readFileSync(new URL("./closure-manifest.json",import.meta.url)));
 assert.deepEqual([...skillPaths(repo)],manifest.sources.map(s=>[s.path,s.blob]));
 const rows=[],definitions=[],sourceIssues=[];
 for(const source of manifest.sources){
  const buf=execFileSync("git",["-C",repo,"show",manifest.commit+":"+source.path],{maxBuffer:32*1024*1024,env:{...process.env,GIT_NO_LAZY_FETCH:"1"}});
  assert.equal(hash(Buffer.concat([Buffer.from("blob "+buf.length+"\0"),buf]),"sha1"),source.blob);
  assert.equal(hash(buf),source.sha256);
  const text=buf.toString("utf8"),ast=parse(text,{sourceType:"module",ecmaVersion:"latest",locations:true});
  const closure=collectFile(source.path,text,source.blob),byKey=new Map(closure.nodes.map(n=>[n.key,n]));
  const imported=new Map();
  for(const decl of ast.body.filter(n=>n.type==="ImportDeclaration"))for(const spec of decl.specifiers){
   if(decl.source.value==="noname"&&roots.has(spec.imported?.name??spec.local.name)&&spec.local.name===spec.imported?.name)continue;
   imported.set(spec.local.name,{kind:"import"});
  }
  const rootScope={parent:null,fn:true,bindings:imported};
  const objects=source.path===CORE?ast.body.filter(x=>x.type==="ExportDefaultDeclaration").map(x=>x.declaration):ast.body.flatMap(x=>x.declarations??[]).filter(x=>x.id.name==="skills").map(x=>x.init);
  assert.equal(objects.length,1);
  const pack=source.path===CORE?"core":source.path.split("/")[3];
  function skill(p,id,parent=null){
   const qualified=pack+"/"+id,propertySha256=hash(text.slice(p.start,p.end)),line=p.loc.start.line;
   const key=qualified+"@"+source.path+":"+line+":"+propertySha256;
   const expected=byKey.get(key);assert.ok(expected&&expected.parent===parent,"source identity drift "+key);byKey.delete(key);
   const def={key,qualified,parent,pack,core:pack==="core",path:source.path,blob:source.blob,definitionLine:line,propertySha256};definitions.push(def);
   if(p.value.type!=="ObjectExpression"){
    sourceIssues.push({key,path:source.path,line,kind:"non-object-definition"});
    scanRole(p,rootScope,r=>rows.push({...def,role:"non-object-definition",...r}));return;
   }
   const seen=new Set();
   for(const q of p.value.properties){
    const role=ownKey(q)??"<dynamic-role>";
    if(seen.has(role)||role==="<dynamic-role>")sourceIssues.push({key,path:source.path,line:q.loc.start.line,kind:"dynamic-or-duplicate-role"});
    seen.add(role);
    if(role==="subSkill"&&q.value?.type==="ObjectExpression"){
     for(const child of q.value.properties){const k=ownKey(child);if(typeof k==="string")skill(child,id+"_"+k,key);else sourceIssues.push({key,path:source.path,line:child.loc.start.line,kind:"dynamic-nested-skill"});}
    }else scanRole(q,rootScope,r=>rows.push({...def,role,...r}));
   }
  }
  for(const p of objects[0].properties){
   const id=ownKey(p);
   if(source.path===CORE&&id==="global"&&p.value.type==="ArrayExpression")continue;
   if(typeof id==="string")skill(p,id);else sourceIssues.push({path:source.path,line:p.loc.start.line,kind:"dynamic-top-level-skill"});
  }
  assert.equal(byKey.size,0,source.path+" closure identities missing");
 }
 assert.equal(definitions.length,9936);assert.equal(definitions.filter(d=>!d.core&&!d.parent).length,6223);assert.equal(definitions.filter(d=>!d.core&&d.parent).length,3644);assert.equal(definitions.filter(d=>d.core).length,69);
 assert.equal(new Set(definitions.map(d=>d.key)).size,definitions.length);
 const agg=new Map(),perSkill=new Map();
 for(const r of rows){
  const k=[r.api,r.access,r.qualification,r.category].join("\0");
  if(!agg.has(k))agg.set(k,{api:r.api,root:r.root,access:r.access,qualification:r.qualification,category:r.category,occurrences:0,skills:new Set(),roles:new Set(),examples:[]});
  const a=agg.get(k);a.occurrences++;a.skills.add(r.key);a.roles.add(r.role);
  if(a.examples.length<3)a.examples.push({key:r.key,role:r.role,path:r.path,line:r.line,column:r.column});
  const sk=r.key+"\0"+k+"\0"+r.role;
  if(!perSkill.has(sk))perSkill.set(sk,{key:r.key,qualified:r.qualified,role:r.role,api:r.api,access:r.access,qualification:r.qualification,category:r.category,occurrences:0});
  perSkill.get(sk).occurrences++;
 }
 const byFrequency=[...agg.values()].map(a=>({...a,skills:a.skills.size,roles:[...a.roles].sort(sort).join("|"),examples:JSON.stringify(a.examples)})).sort((a,b)=>b.occurrences-a.occurrences||sort(a.api,b.api)||sort(a.access,b.access)||sort(a.qualification,b.qualification));
 const scopeRows=rows.filter(r=>roots.has(r.root)&&!["unknown-receiver","dynamic-member","derived-receiver"].includes(r.qualification)&&r.access!=="control");
 const perApi=new Map();
 for(const r of scopeRows){if(!perApi.has(r.api))perApi.set(r.api,{api:r.api,occurrences:0,skills:new Set(),roles:new Set(),access:new Set(),example:null});const a=perApi.get(r.api);a.occurrences++;a.skills.add(r.key);a.roles.add(r.role);a.access.add(r.access);a.example??={key:r.key,role:r.role,path:r.path,line:r.line,column:r.column};}
 const top=[...perApi.values()].map(a=>({...a,skills:a.skills.size,roles:[...a.roles].sort(sort),access:[...a.access].sort(sort)})).sort((a,b)=>b.occurrences-a.occurrences||sort(a.api,b.api));
 const histogram=(items,fn)=>Object.fromEntries([...items.reduce((m,r)=>m.set(fn(r),(m.get(fn(r))??0)+1),new Map())].sort(([a],[b])=>sort(a,b)));
 const summary={schema:"opensha/noname-interface-matrix/1",upstream:{commit:manifest.commit,tree:manifest.tree},sourceFiles:manifest.sources.length,definitions:{all:definitions.length,topNonCore:6223,nestedNonCore:3644,core:69},sourceIssues:sourceIssues.length,occurrences:rows.length,qualifiedSyntacticReferences:scopeRows.length,distinctQualifiedSyntacticAPI:perApi.size,qualifiedAggregateRows:byFrequency.length,skillRoleRows:perSkill.size,byAccess:histogram(rows,r=>r.access),byQualification:histogram(rows,r=>r.qualification),byCategory:histogram(rows,r=>r.category),byRoot:histogram(scopeRows,r=>r.root),top:top.slice(0,100),semanticWarning:"Occurrences are static AST references, not runtime call counts; direct named roots/immutable alias are syntactic candidates, not actual receiver or operation equivalence. Nested path intermediates are also read occurrences. Dynamic/unknown/derived rows held. No skill playability implied."};
 mkdirSync(out,{recursive:true});
 writeCsv(resolve(out,"occurrences.csv"),["key","qualified","parent","pack","core","path","blob","definitionLine","propertySha256","role","api","root","access","category","qualification","line","column","endLine","endColumn","extra"],rows);
 writeCsv(resolve(out,"api-aggregation.csv"),["api","root","access","qualification","category","occurrences","skills","roles","examples"],byFrequency);
 writeCsv(resolve(out,"skill-role-api.csv"),["key","qualified","role","api","access","qualification","category","occurrences"],[...perSkill.values()]);
 writeCsv(resolve(out,"definitions.csv"),["key","qualified","parent","pack","core","path","blob","definitionLine","propertySha256"],definitions);
 writeFileSync(resolve(out,"source-issues.json"),JSON.stringify(sourceIssues,null,2)+"\n");
 writeFileSync(resolve(out,"summary.json"),JSON.stringify(summary,null,2)+"\n");
 console.log("NONAME_INTERFACE_MATRIX "+JSON.stringify({...summary,top:undefined}));
 for(const a of summary.top.slice(0,60))console.log("NONAME_API "+JSON.stringify({api:a.api,occurrences:a.occurrences,skills:a.skills,access:a.access,example:{path:a.example.path,line:a.example.line,column:a.example.column}}));
}
const [repo,out]=process.argv.slice(2);assert.ok(repo&&out,"usage: matrix.mjs code-only-upstream-git output-directory");run(repo,out);
