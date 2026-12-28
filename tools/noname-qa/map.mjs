// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {execFileSync} from "node:child_process";
const require=createRequire(import.meta.url);
const acorn=require(process.env.OPENSHA_ACORN??"acorn");
const [repo,source,rosterPath,generatedPath,out]=process.argv.slice(2);
if(!repo||!source||!rosterPath||!generatedPath||!out)throw Error("usage: map.mjs upstreamGit materializedCode targetRoster targetGenerated privateOutput");
const PIN="8bacf20aa4be118c50b573678a53b12bf7e34280",TREE="295b698d6407be077fbb1d3b25c6d5237e4f1490";
const git=(...args)=>execFileSync("git",["-C",repo,...args],{encoding:"utf8",maxBuffer:32*1024*1024}).trim();
assert.equal(git("rev-parse",PIN+"^{tree}"),TREE);
const paths=new Map(git("ls-tree","-r",PIN).split("\n").map(l=>{const [info,p]=l.split("\t");return [p,info.split(" ")[2]]}));
const sha=s=>createHash("sha256").update(s).digest("hex"),blob=s=>createHash("sha1").update("blob "+s.length+"\0").update(s).digest("hex");
const root="apps/core/character",read=f=>{const bytes=fs.readFileSync(path.join(source,f));assert.equal(blob(bytes),paths.get(f),f+" blob");return bytes.toString("utf8");};
const key=p=>p?.computed?null:p?.key?.name??p?.key?.value??null;
const UNKNOWN=Symbol("unknown");
function value(n){if(!n)return UNKNOWN;if(n.type==="Literal")return n.value;if(n.type==="TemplateLiteral"&&!n.expressions.length)return n.quasis.map(q=>q.value.cooked).join("");if(n.type==="ArrayExpression"){const a=n.elements.map(value);return a.includes(UNKNOWN)?UNKNOWN:a;}if(n.type==="ObjectExpression"){const a={};for(const p of n.properties){const k=key(p),v=value(p.value);if(k===null||v===UNKNOWN)return UNKNOWN;a[k]=v;}return a;}return UNKNOWN;}
const props=n=>new Map((n?.properties??[]).map(p=>[key(p),p.value]));
function objectFile(f,name){const text=read(f),tree=acorn.parse(text,{sourceType:"module",ecmaVersion:"latest",locations:true});const candidates=tree.body.flatMap(x=>x.declarations??[]).filter(x=>x.id.name===name);assert.equal(candidates.length,1,f+" declaration");const obj=candidates[0].init;assert.equal(obj.type,"ObjectExpression",f+" literal object");if(name!=="translates")assert.ok(obj.properties.every(p=>key(p)!==null),f+" computed property");return {obj,text,tree};}
function csv(s){const rows=[];let row=[],field="",quoted=false;for(let i=0;i<s.length;i++){const c=s[i];if(c==='"'){if(quoted&&s[i+1]==='"'){field+='"';i++;}else quoted=!quoted;}else if(c===","&&!quoted){row.push(field);field="";}else if((c==="\n"||c==="\r"&&s[i+1]!=="\n")&&!quoted){row.push(field);rows.push(row);row=[];field="";}else if(c!=="\r"||quoted)field+=c;}assert.ok(!quoted);if(field||row.length){row.push(field);rows.push(row);}const keys=rows.shift();return rows.filter(x=>x.some(Boolean)).map(x=>{assert.equal(x.length,keys.length);return Object.fromEntries(keys.map((k,i)=>[k,x[i]]));});}
const counted=()=>new Map(),inc=(m,k,n=1)=>m.set(k,(m.get(k)??0)+n),sorted=m=>Object.fromEntries([...m].sort((a,b)=>b[1]-a[1]||String(a[0]).localeCompare(String(b[0]))));
const add=(m,k,v)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(v);},distinct=a=>[...new Set(a)],norm=s=>typeof s==="string"?s.normalize("NFC").trim():null;
function walk(n,fn){if(!n||typeof n!=="object")return;if(typeof n.type==="string")fn(n);for(const [k,v] of Object.entries(n)){if(["loc","start","end","raw"].includes(k))continue;if(Array.isArray(v))for(const x of v)walk(x,fn);else if(v&&typeof v==="object")walk(v,fn);}}
function staticExpr(n,env){
 if(!n)return UNKNOWN;if(n.type==="Literal")return n.value;if(n.type==="Identifier")return env[n.name]??UNKNOWN;
 if(n.type==="MemberExpression"&&!n.computed&&n.object.type==="Identifier"&&n.object.name==="_status"&&n.property.name==="mode")return UNKNOWN;
 if(n.type==="UnaryExpression"&&n.operator==="!"){const a=staticExpr(n.argument,env);return a===UNKNOWN?UNKNOWN:!a;}
 if(n.type==="ArrayExpression"){const a=n.elements.map(x=>staticExpr(x,env));return a.includes(UNKNOWN)?UNKNOWN:a;}
 if(n.type==="CallExpression"&&n.callee.type==="MemberExpression"&&!n.callee.computed&&n.callee.property.name==="includes"&&n.arguments.length===1){const a=staticExpr(n.callee.object,env),b=staticExpr(n.arguments[0],env);return Array.isArray(a)&&b!==UNKNOWN?a.includes(b):UNKNOWN;}
 if(n.type==="BinaryExpression"&&["==","===","!=","!=="].includes(n.operator)){const a=staticExpr(n.left,env),b=staticExpr(n.right,env);return a===UNKNOWN||b===UNKNOWN?UNKNOWN:(n.operator==="=="||n.operator==="===")?a===b:a!==b;}
 if(n.type==="LogicalExpression"){const a=staticExpr(n.left,env),b=staticExpr(n.right,env);if(n.operator==="&&")return a===false||b===false?false:a===true&&b===true?true:UNKNOWN;if(n.operator==="||")return a===true||b===true?true:a===false&&b===false?false:UNKNOWN;}
 return UNKNOWN;
}
const UNKNOWN_RETURN=Symbol("fallthrough");
function flow(stmts,env){let possible=[UNKNOWN_RETURN];for(const s of stmts){if(!possible.includes(UNKNOWN_RETURN))break;let step;if(s.type==="ReturnStatement")step=[staticExpr(s.argument,env)];else if(s.type==="BlockStatement")step=flow(s.body,env);else if(s.type==="IfStatement"){const v=staticExpr(s.test,env),ev=x=>!x?[UNKNOWN_RETURN]:flow(x.type==="BlockStatement"?x.body:[x],env);step=v===true?ev(s.consequent):v===false?ev(s.alternate):distinct([...ev(s.consequent),...ev(s.alternate)]);}else step=[UNKNOWN];possible=distinct([...possible.filter(x=>x!==UNKNOWN_RETURN),...step]);}return possible;}
function filterDecision(f){if(!f)return "pass";if(!["FunctionExpression","ArrowFunctionExpression"].includes(f.type))return "unknown";const env={[f.params[0]?.name??"mode"]:"identity"};const v=f.body.type==="BlockStatement"?flow(f.body.body,env):[staticExpr(f.body,env)];return v.length===1&&v[0]===true?"pass":v.length===1&&v[0]===false?"reject":"unknown";}
const config=JSON.parse(read("apps/core/game/config.json"));
const packNames=fs.readdirSync(path.join(source,root),{withFileTypes:true}).filter(x=>x.isDirectory()).map(x=>x.name).sort();
const globals=new Map(),localTrans=new Map(),filters=new Map(),skillById=new Map(),characters=[],skills=[],parseStats={characters:0,translationFiles:0,skillFiles:0,filterFiles:0,registrations:0,ignoredFilterExports:[],dynamicTranslationEntries:[],duplicateKeys:[]};
for(const pack of packNames){
 const f=root+"/"+pack+"/translate.js",tr=objectFile(f,"translates");parseStats.translationFiles++;const local=new Map();
 for(const p of tr.obj.properties){const k=key(p),v=value(p.value);if(k===null){parseStats.dynamicTranslationEntries.push({file:f,line:p.loc.start.line,kind:p.type});continue;}if(typeof v!=="string"&&k!==null)parseStats.dynamicTranslationEntries.push({file:f,line:p.loc.start.line,kind:p.kind==="get"?"getter":p.value.type,key:k});if(typeof v==="string"){if(local.has(k)&&local.get(k)!==v)parseStats.duplicateKeys.push({file:f,key:k});local.set(k,v);}}
 localTrans.set(pack,local);
 for(const [id,v] of local)add(globals,id,{pack,v});
 const ff=root+"/"+pack+"/characterFilter.js";
 if(paths.has(ff)){const obj=objectFile(ff,"characterFilters").obj;parseStats.filterFiles++;for(const p of obj.properties)add(filters,key(p),{pack,decision:filterDecision(p.value),file:ff,line:p.loc.start.line});}
 // The registration code is read/parsed but not evaluated; default pack membership comes from config.
 const idx=root+"/"+pack+"/index.js",ast=acorn.parse(read(idx),{sourceType:"module",ecmaVersion:"latest"});let registration=null;
 walk(ast,n=>{if(n.type==="ObjectExpression"){const m=props(n);if(value(m.get("name"))===pack&&m.has("character")&&m.has("skill"))registration={connect:value(m.get("connect"))};}});
 assert.ok(registration,pack+" registry");parseStats.registrations++;
 const sf=pack==="offline"?[...paths.keys()].filter(p=>p.startsWith(root+"/offline/skill/")&&p.endsWith(".js")).sort():[root+"/"+pack+"/skill.js"];
 for(const file of sf){const {obj,text}=objectFile(file,"skills");parseStats.skillFiles++;
  for(const skill of obj.properties){const id=key(skill),m=props(skill.value);assert.equal(skill.value.type,"ObjectExpression");const keyList=[...m.keys()];const body=sha(text.slice(skill.value.start,skill.value.end));let calls=new Map(),runtimeCalls=new Map(),legacyStep=false,asyncContent=false,mutation=false,dynamicMeta=false,subskills=0;
  for(const p of skill.value.properties){if(p.type==="SpreadElement"||key(p)===null)dynamicMeta=true;}
  const scan=(node,target)=>walk(node,n=>{if(n.type==="Literal"&&typeof n.value==="string"&&/^step \d+$/.test(n.value))legacyStep=true;if(n.type==="CallExpression"&&n.callee.type==="MemberExpression"){const method=n.callee.computed?null:n.callee.property.name;if(method)inc(target,method);else inc(target,"<computed-call>");}if(n.type==="AssignmentExpression"&&n.left.type==="MemberExpression")mutation=true;});
  for(const prop of ["content","cost","filter","filterTarget","filterCard","filterOk","onuse","onremove","init","mod","viewAs","subSkill"])if(m.has(prop)){scan(m.get(prop),runtimeCalls);if(prop==="subSkill")subskills=m.get(prop).properties?.length??0;}
  walk(skill.value,n=>{if(n.type==="CallExpression"&&n.callee.type==="MemberExpression"){const method=n.callee.computed?null:n.callee.property.name;if(method)inc(calls,method);else inc(calls,"<computed-call>");}});
  const content=m.get("content");asyncContent=!!content?.async;
  const trigger=value(m.get("trigger"));const contentBody=content?.body?.body??[];let drawOnly=false,drawCount=null;
  if(contentBody.length===1){const st=contentBody[0];let e=st.type==="ExpressionStatement"?st.expression:st.type==="ReturnStatement"?st.argument:null;if(e?.type==="AwaitExpression")e=e.argument;if(e?.type==="CallExpression"&&e.callee.type==="MemberExpression"&&!e.callee.computed&&e.callee.object.type==="Identifier"&&e.callee.object.name===content.params[2]?.name&&e.callee.property.name==="draw"&&e.arguments.length<=1){const n=e.arguments.length?value(e.arguments[0]):1;if(Number.isInteger(n)&&n>0){drawOnly=true;drawCount=n;}}}
  const unsupportedMeta=["enable","mod","viewAs","group","subSkill","inherit","sourceSkill","init","onremove","onuse","cost","usable","limited","juexingji","zhuSkill","hiddenSkill","charlotte","global","round","charge","mark","forcedDie","forceDie","direct","triggered","filterCard","filterTarget","filterOk"].filter(x=>m.has(x));
  const safeTrigger=trigger!==UNKNOWN&&trigger&&Object.keys(trigger).length===1&&["phaseJieshuBegin","useCard"].includes(trigger.player);
  const noFilter=!m.has("filter");const allowedKeys=new Set(["audio","trigger","frequent","forced","content","ai","popup","prompt","prompt2","check","filter"]);
  const strictShape=drawOnly&&safeTrigger&&noFilter&&!unsupportedMeta.length&&!dynamicMeta&&!legacyStep&&keyList.every(k=>allowedKeys.has(k))&&(value(m.get("forced"))===true||value(m.get("frequent"))===true)&&!m.has("check");
  const category=strictShape?"reviewable_draw_only_trigger":drawOnly&&safeTrigger?"draw_only_with_extra_semantics":m.has("mod")||m.has("viewAs")?"modifier_or_viewas":m.has("group")||m.has("subSkill")?"group_or_subskill":m.has("inherit")?"inherit_alias":legacyStep?"legacy_step":m.has("enable")?"active_enable":m.has("trigger")?"trigger_other":"other";
  const record={key:pack+"/"+id,pack,id,file,line:skill.loc.start.line,blob:paths.get(file),bodySha256:body,propertySha256:sha(text.slice(skill.start,skill.end)),topKeys:keyList.sort(),category,drawCount,trigger:trigger===UNKNOWN?null:trigger,asyncContent,legacyStep,subskills,mutation,dynamicMeta,runtimeCalls:sorted(runtimeCalls),allCalls:sorted(calls)};
  skills.push(record);add(skillById,id,record);
  }
 }
 const cf=root+"/"+pack+"/character.js",{obj}=objectFile(cf,"characters");parseStats.characters++;
 for(const p of obj.properties){assert.equal(p.value.type,"ObjectExpression");const id=key(p),m=props(p.value),rawSkills=value(m.get("skills")),tags=["isUnseen","isAiForbidden","isBoss","isHiddenBoss","isMinskin","hasHiddenSkill","dualSideCharacter","initFilters","groupInGuozhan","doubleGroup"].filter(k=>m.has(k)&&value(m.get(k))!==false);characters.push({key:pack+"/"+id,pack,id,file:cf,blob:paths.get(cf),line:p.loc.start.line,sex:value(m.get("sex")),group:value(m.get("group")),hp:value(m.get("hp")),skills:Array.isArray(rawSkills)?rawSkills:null,tags,defaultPack:config.characters.includes(pack),stockSgsPack:config.all.sgscharacters.includes(pack),connect:registration.connect===true});}
}
// Global engine skills are deliberately separate from character-pack definitions.
const coreFile="apps/core/noname/library/skill.js",coreText=read(coreFile),coreAst=acorn.parse(coreText,{sourceType:"module",ecmaVersion:"latest",locations:true});
const core=coreAst.body.find(x=>x.type==="ExportDefaultDeclaration").declaration;assert.equal(core.type,"ObjectExpression");
const coreSkills=core.properties.filter(p=>p.value.type==="ObjectExpression").map(p=>({key:"core/"+key(p),id:key(p),file:coreFile,blob:paths.get(coreFile),line:p.loc.start.line,bodySha256:sha(coreText.slice(p.value.start,p.value.end)),propertySha256:sha(coreText.slice(p.start,p.end)),category:"engine_core_specialist"}));
const allCoreIds=new Map(coreSkills.map(s=>[s.id,s]));
function sourceAssignment(file,name){const ast=acorn.parse(read(file),{sourceType:"module",ecmaVersion:"latest",locations:true});let result=null;walk(ast,n=>{if(n.type==="AssignmentExpression"&&n.left.type==="MemberExpression"&&n.left.object.name==="window"&&n.left.property.name===name)result=n.right;});assert.ok(result&&result.type==="ObjectExpression");return result;}
const replace=sourceAssignment("apps/core/character/replace.js","noname_character_replace");
const replacementGroups=replace.properties.map(p=>({group:key(p),ids:value(p.value)}));assert.ok(replacementGroups.every(r=>Array.isArray(r.ids)));
const rank=sourceAssignment("apps/core/character/rank.js","noname_character_rank");
const rankListKeys=rank.properties.map(p=>key(p));
function translation(pack,id){const local=localTrans.get(pack)?.get(id);if(local!==undefined)return {value:local,pack};const list=globals.get(id)??[],vals=distinct(list.map(x=>x.v));return vals.length===1?{value:vals[0],pack:list[0].pack}:null;}
const heroIds=new Map(),nameMap=new Map(),shortMap=new Map();for(const c of characters)add(heroIds,c.id,c);
const allCalls=counted(),categories=counted(),keyTotals=counted(),roleRefs=new Set(),refMissing=new Set(),refAmbiguous=new Set();
for(const c of characters){const cn=translation(c.pack,c.id),prefix=translation(c.pack,c.id+"_prefix");c.name=cn?norm(cn.value):null;c.namePack=cn?.pack??null;c.prefix=prefix?norm(prefix.value):null;c.labels=c.skills?.map(id=>({id,label:norm(translation(c.pack,id)?.value),descriptionSha256:translation(c.pack,id+"_info")?sha(norm(translation(c.pack,id+"_info").value)):null,definitions:(skillById.get(id)??(allCoreIds.has(id)?[allCoreIds.get(id)]:[])).map(x=>({key:x.key,blob:x.blob,bodySha256:x.bodySha256,propertySha256:x.propertySha256,category:x.category}))}))??null;
 for(const s of c.labels??[]){roleRefs.add(s.id);if(!s.definitions.length)refMissing.add(s.id);if(distinct(s.definitions.map(d=>d.bodySha256)).length>1)refAmbiguous.add(s.id);}
 const filter=filters.get(c.id)??[],decisions=distinct(filter.map(x=>x.decision));
 c.identityFilter=filter;c.identity="eligible-default-config-static";
 if(c.tags.includes("isUnseen")||c.tags.includes("isAiForbidden")||config.forbidai.includes(c.id)||config.banned.includes(c.id))c.identity="excluded-unseen-or-ai-ban";
 else if(c.tags.some(t=>["isBoss","isHiddenBoss","isMinskin"].includes(t)))c.identity="excluded-special-entity";
 else if(decisions.includes("reject")&&decisions.length===1)c.identity="excluded-identity-filter";
 else if(decisions.includes("unknown")||decisions.length>1)c.identity="hold-dynamic-or-conflicting-filter";
 else if(heroIds.get(c.id).length>1)c.identity="hold-duplicate-runtime-id";
 else if(!c.defaultPack)c.identity="eligible-optional-pack-static";
 if(c.name)add(nameMap,c.name,c);
 if(c.prefix&&c.name?.startsWith(c.prefix)&&c.name!==c.prefix)add(shortMap,c.name.slice(c.prefix.length).trim(),c);
}
for(const s of skills){inc(categories,s.category);for(const k of s.topKeys)inc(keyTotals,k);for(const [k,v] of Object.entries(s.runtimeCalls))inc(allCalls,k,v);}
const rosterBytes=fs.readFileSync(rosterPath),generatedBytes=fs.readFileSync(generatedPath);assert.equal(blob(rosterBytes),"98ef1143081b0395223ed068f9542525eb09e7fa","fixed historical coordinator roster blob");assert.equal(blob(generatedBytes),"863cb863fac0f35efce497124013f6ad164a7a4a","fixed historical54 registry blob");const oldRows=csv(rosterBytes.toString("utf8"));assert.equal(oldRows.length,new Set(oldRows.map(x=>x.version_key)).size);
const oldGen=generatedBytes.toString("utf8"),pilot=JSON.parse(oldGen.match(/^export const pilotRoster = (\[.*\]) as const;/m)[1]);
const oldMap=oldRows.map(r=>{const exact=(nameMap.get(norm(r.hero))??[]),pref=(shortMap.get(norm(r.hero))??[]).filter(x=>!exact.includes(x));const status=r.version!=="经典"?"deferred-nonclassic":exact.length===1?"unique-exact-visible-label":exact.length>1?"ambiguous-visible-label":pref.length===1?"unique-explicit-prefix-stripped-review":pref.length>1?"ambiguous-explicit-prefix-stripped-review":"unmatched-name";
 return {target:r.version_key,unit:r.unit_key,name:r.hero,version:r.version,revision:r.wiki_revision,source:r.reference_url,status,exact:exact.map(c=>({key:c.key,identity:c.identity,skillIds:c.skills})),prefixOnly:pref.map(c=>({key:c.key,identity:c.identity,skillIds:c.skills})),prior54:pilot.some(p=>p.name===r.version_key),semanticEquivalent:false};});
const perPack={};for(const p of packNames){const a=characters.filter(c=>c.pack===p),s=skills.filter(x=>x.pack===p),statuses=counted();for(const c of a)inc(statuses,c.identity);perPack[p]={characters:a.length,skills:s.length,defaultPack:config.characters.includes(p),statuses:sorted(statuses),named:a.filter(c=>c.name).length};}
const statusCounts=counted(),oldCounts=counted(),old54Counts=counted();for(const c of characters)inc(statusCounts,c.identity);for(const r of oldMap){inc(oldCounts,r.status);if(r.prior54)inc(old54Counts,r.status);}
const duplicateHeroes=[...heroIds].filter(([,v])=>v.length>1).map(([id,a])=>({id,keys:a.map(c=>c.key)})),duplicateSkills=[...skillById].filter(([,v])=>v.length>1).map(([id,a])=>({id,keys:a.map(c=>c.key),distinctBodies:distinct(a.map(c=>c.bodySha256)).length}));
const stats={schema:"opensha-noname-static-catalog/1",commit:PIN,tree:TREE,staticOnly:true,identityScenario:"ordinary single-general offline identity default pack configuration; dynamic filter unknown, hidden/AI excluded; runtime game selection untested",packs:packNames.length,parseStats,coreSkillObjects:coreSkills.length,coreGlobalRegistryArray:core.properties.filter(p=>p.value.type==="ArrayExpression").length,replacementGroupCount:replacementGroups.length,replacementCanonicalMembers:distinct(replacementGroups.flatMap(g=>g.ids).filter(id=>heroIds.has(id))).length,rankListKeys,rankedScope:"upstream rank.js strength tiers are not a ranked pool; actual versus ladder uses chooseCharacterFour, separate from chooseCharacterTwo; no ranked acceptance inferred",explicitIdentityFilterCount:[...filters.values()].flat().length,canonicalCharacters:characters.length,uniqueRuntimeHeroIds:heroIds.size,uniqueVisibleNames:nameMap.size,untranslatedHeroes:characters.filter(c=>!c.name).length,duplicateVisibleNameGroups:[...nameMap].filter(([,a])=>a.length>1).length,duplicateHeroes,identityCounts:sorted(statusCounts),perPack,skillObjects:skills.length,uniqueGlobalSkillIds:skillById.size,subskillDefinitions:skills.reduce((n,s)=>n+s.subskills,0),duplicateSkills,referencedPrintedSkillIds:roleRefs.size,referencedMissingTopLevelDefinitions:refMissing.size,referencedAmbiguousBodies:refAmbiguous.size,missingReferencedIds:[...refMissing].sort(),ambiguousReferencedIds:[...refAmbiguous].sort(),skillCategories:sorted(categories),featureCounts:sorted(keyTotals),runtimeCalls:sorted(allCalls),targetRows:oldRows.length,targetPages:distinct(oldRows.map(r=>r.unit_key)).length,targetComparison:sorted(oldCounts),old54Comparison:sorted(old54Counts),canonicalAcceptance:false};
fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,"catalog.private.json"),JSON.stringify({stats,characters,skills,coreSkills,replacementGroups,oldMap},null,2)+"\n");fs.writeFileSync(path.join(out,"summary.json"),JSON.stringify(stats,null,2)+"\n");
console.log(JSON.stringify({packs:stats.packs,characters:stats.canonicalCharacters,heroIds:stats.uniqueRuntimeHeroIds,identity:stats.identityCounts,skillObjects:stats.skillObjects,coreSkillObjects:stats.coreSkillObjects,skillIds:stats.uniqueGlobalSkillIds,ref:stats.referencedPrintedSkillIds,missing:stats.referencedMissingTopLevelDefinitions,ambiguous:stats.referencedAmbiguousBodies,subskills:stats.subskillDefinitions,skillCategories:stats.skillCategories,target:stats.targetComparison,old54:stats.old54Comparison},null,2));
