const fs=require("node:fs"),{execFileSync}=require("node:child_process");
const acorn=require("internal/deps/acorn/acorn/dist/acorn");
const EXACT_UPSTREAM="8bacf20aa4be118c50b573678a53b12bf7e34280";
const isSha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x);
function buildIndex({tree,readMetadata,sourceCommit,userAttested=false}){
 if(!isSha(sourceCommit)||typeof readMetadata!=="function"||!Array.isArray(tree))throw Error("Exact source commit/tree/reader required");
const meta=tree.filter(x=>x.type==="blob"&&/^100(644|755)$/.test(x.mode)&&isSha(x.sha)&&/^apps\/core\/character\/[^/]+\/(?:character|skill|voices)\.js$/.test(x.path));
const audio=new Map(tree.filter(x=>x.type==="blob"&&/^100(644|755)$/.test(x.mode)&&isSha(x.sha)&&/^apps\/core\/audio\/(?:skill|die)\/[^/]+\.mp3$/i.test(x.path)).map(x=>[x.path.slice("apps/core/audio/".length),x]));
const allowed=new Map(meta.map(x=>[x.path,x.sha]));const read=x=>{if(allowed.get(x.path)!==x.sha)throw Error("Nonmetadata read prohibited");return readMetadata(x);};
const Unknown=Symbol("unknown"),has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
function name(p){if(!p.key)return null;return !p.computed&&(p.key.type==="Identifier"||p.key.type==="Literal")?String(p.key.name??p.key.value):p.computed&&p.key.type==="Literal"?String(p.key.value):null}
function literal(n){
 if(!n)return Unknown;
 if(n.type==="Literal"&&["string","number","boolean"].includes(typeof n.value)||n?.type==="Literal"&&n.value===null)return n.value;
 if(n.type==="ArrayExpression"){const a=n.elements.map(literal);return a.includes(Unknown)?Unknown:a;}
 if(n.type==="ObjectExpression"){const o=Object.create(null);for(const p of n.properties){const k=name(p);if(p.type!=="Property"||k===null)return Unknown;const v=literal(p.value);if(v===Unknown)return Unknown;o[k]=v;}return o;}
 return Unknown;
}
function parse(x){
 const ast=acorn.parse(read(x),{ecmaVersion:"latest",sourceType:"module"});
 const binds=new Map();for(const n of ast.body){if(n.type==="VariableDeclaration")for(const d of n.declarations)if(d.id.type==="Identifier")binds.set(d.id.name,d.init);}
 const e=ast.body.find(n=>n.type==="ExportDefaultDeclaration")?.declaration;
 const obj=e?.type==="Identifier"?binds.get(e.name):e;
 if(obj?.type!=="ObjectExpression")throw Error("no supported default object");
 return obj;
}
function mapFields(node){if(node?.type!=="ObjectExpression")return Unknown;const m=Object.create(null);for(const p of node.properties){const k=name(p);if(k===null||p.type!=="Property")return Unknown;m[k]=literal(p.value);}return m;}
const scriptHint=n=>{const t=literal(n);if(typeof t!=="string")return "unknown";if(/[\u3040-\u30ff]/u.test(t))return "Jpan";if(/[\uac00-\ud7af]/u.test(t))return "Hang";if(/\p{Script=Han}/u.test(t))return "Hani";if(/\p{Script=Latin}/u.test(t))return "Latn";return "unknown";};
function props(obj){const o=new Map();if(obj?.type!=="ObjectExpression")return o;for(const p of obj.properties){if(p.type!=="Property")continue;const k=name(p);if(k===null)continue;o.set(k,p.value);}return o;}
const heroes=[],skills=new Map(),voiceKeys=new Map(),unknown=[],collisions=[];
function put(map,k,v){if(!map.has(k))map.set(k,[]);map.get(k).push(v)}
for(const x of meta){
 const [, , , pack, file]=x.path.split("/");let obj;
 try{obj=parse(x)}catch(e){unknown.push({path:x.path,error:"parse-or-export-unsupported",reason:e.message.split("\n")[0].slice(0,180)});continue;}
 if(file==="voices.js"){for(const [k,node] of props(obj)){if(k.startsWith("#"))put(voiceKeys,k,{pack,path:x.path,blob:x.sha,captionScriptHint:scriptHint(node)});}continue;}
 if(file==="skill.js"){
   const collect=(o,prefix="",parentId=null)=>{for(const [id,node] of props(o)){const full=prefix+id,fields=props(node),values={};
    for(const k of ["audio","audioname","audioname2","inherit","logAudio","logAudio2","sourceSkill"]){if(fields.has(k))values[k]=(k==="audioname2"||k==="logAudio2")?mapFields(fields.get(k)):literal(fields.get(k));}
    put(skills,full,{id:full,parentId,pack,path:x.path,blob:x.sha,fields:values,unsupported:node.type!=="ObjectExpression"||node.properties?.some(p=>p.type==="SpreadElement"||p.computed&&p.key.type!=="Literal")===true});
    if(fields.has("subSkill"))collect(fields.get("subSkill"),full+"_",full);
   }};collect(obj);continue;
 }
 for(const [id,node] of props(obj)){
   let skillIds=Unknown,tempname=[],die=undefined,hp=Unknown,extraUnknown=false;
   if(node.type==="ObjectExpression"){const p=props(node);skillIds=literal(p.get("skills"));hp=literal(p.get("hp"));if(p.has("dieAudios"))die=literal(p.get("dieAudios"));if(p.has("tempname"))tempname=literal(p.get("tempname"));extraUnknown=node.properties.some(p=>p.type==="SpreadElement"||p.computed&&p.key.type!=="Literal");}
   else if(node.type==="ArrayExpression"){const a=node.elements;skillIds=literal(a[3]);hp=literal(a[2]);const extras=a[4]?literal(a[4]):[];if(Array.isArray(extras)){const dies=extras.filter(e=>typeof e==="string"&&e.startsWith("die:")).map(e=>e.slice(4));if(dies.length)die=dies;tempname=extras.filter(e=>typeof e==="string"&&e.startsWith("tempname:")).map(e=>e.slice(9));}else extraUnknown=true;}
   heroes.push({id,pack,path:x.path,blob:x.sha,hp:hp===Unknown?null:hp,skillIds:Array.isArray(skillIds)&&skillIds.every(x=>typeof x==="string")?skillIds:null,die,tempname:Array.isArray(tempname)?tempname:[],extraUnknown:extraUnknown||tempname===Unknown});
 }
}
const heroMap=new Map();for(const h of heroes)put(heroMap,h.id,h);
const source=(m)=>({pack:m.pack,path:m.path,blob:m.blob});
const rights={userAttested:Boolean(userAttested),attestedScope:userAttested?"skill-and-die audio (user statement; scope artifact not supplied)":null,codeLicense:sourceCommit===EXACT_UPSTREAM?"GPL-3.0-only (verified upstream source)":"not-reviewed-for-this-source",recordingLicense:"unknown",upstreamOriginalRights:"not-independently-verified",redistributionScope:"pending-verification",actualPlayback:"not-performed",allowDistribution:false};
function resolve(kind,id,h,override,seen=[],suffixNames=[],depth=0){
 const gaps=new Set(),files=[];
 if(depth>20||seen.includes(kind+":"+id)){gaps.add("alias-depth-or-cycle");return {files,gaps:[...gaps]}}
 const records=kind==="skill"?skills.get(id):heroMap.get(id);
 if(!records?.length&&override===undefined){gaps.add("id-definition-missing");return {files,gaps:[...gaps]}}
 if(records?.length>1){gaps.add("ambiguous-internal-id");return {files,gaps:[...gaps]}}
 const record=records?.[0];
 let audioInfo=override,names=[...(h.tempname??[]),h.id],suffix=suffixNames.slice();
 if(kind==="skill"){
  if(record?.unsupported){gaps.add("nonliteral-skill-definition");return {files,gaps:[...gaps]}}
  const f=record?.fields??{};
  if(f.audioname===Unknown||f.audioname2===Unknown||f.logAudio2===Unknown){gaps.add("dynamic-audio-override");return {files,gaps:[...gaps]}}
  if(Array.isArray(f.audioname))suffix.push(...f.audioname);
  if(audioInfo===undefined){
   const hasSelectedDynamic=f.logAudio2&&names.some(n=>has(f.logAudio2,n));if(hasSelectedDynamic){gaps.add("dynamic-audio-override");return {files,gaps:[...gaps]}}
   if(f.audioname2&&typeof f.audioname2==="object"){
    const match=names.find(n=>has(f.audioname2,n));if(match!==undefined)audioInfo=f.audioname2[match];
   }
   if(audioInfo===undefined&&f.logAudio!==undefined){gaps.add("dynamic-audio-override");return {files,gaps:[...gaps]}}
   if(audioInfo===undefined)audioInfo=f.audio;
   if(audioInfo===undefined&&f.inherit!==undefined){gaps.add("inherit-needs-merged-runtime");return {files,gaps:[...gaps]}}
   if(audioInfo===undefined)audioInfo=false;
  }
 }else if(audioInfo===undefined){
  if(record?.extraUnknown){gaps.add("unknown-character-metadata");return {files,gaps:[...gaps]}}
  audioInfo=record?.die;if(Array.isArray(audioInfo)&&!audioInfo.length||audioInfo===undefined)audioInfo=true;
 }
 if(audioInfo===Unknown){gaps.add("nonliteral-audio");return {files,gaps:[...gaps]}}
 const seen2=[...seen,kind+":"+id],nameSuffix=kind==="skill"?names.find(x=>suffix.includes(x)):undefined;
 function add(path,ext,name){
   const rel=path+name+ext,allowedPath=path===kind+"/"&&/^[^/\\]+\.mp3$/i.test(name+ext);
   if(!allowedPath){gaps.add("nonapproved-category-or-external-path");return}
   const e=audio.get(rel),voice="#"+name+(kind==="die"?":die":"");
   files.push({path:"apps/core/audio/"+rel,assetBlobSha:e?.sha??null,pathPresent:Boolean(e),voiceKey:voice,voiceKeySource:(voiceKeys.get(voice)??[]).map(x=>({pack:x.pack,path:x.path,blob:x.blob,captionScriptHint:x.captionScriptHint})),audioLanguage:"unverified",resolvedInternalId:id,aliasChain:seen2,rights});
   if(!e)gaps.add("file-not-in-exact-tree");
 }
 function ref(n,ov,limit){const r=resolve(kind,n,h,ov,seen2,suffix,depth+1);files.push(...(limit===undefined?r.files:r.files.slice(0,limit)));r.gaps.forEach(g=>gaps.add(g));}
 function visit(a){
  if(a===null||a===false)return;
  if(Array.isArray(a)){if(kind==="skill"&&a.length===2&&typeof a[0]==="string"&&typeof a[1]==="number"){if(skills.has(a[0]))ref(a[0],undefined,a[1]);else ref(a[0],a[1]);return;}a.forEach(visit);return}
  if(typeof a!=="number"&&typeof a!=="boolean"&&typeof a!=="string"){gaps.add("unsupported-audio-format");return}
  const z=String(a);
  if(z.startsWith("data:")||z.startsWith("blob:")||z.startsWith("ext:")){gaps.add("nonapproved-category-or-external-path");return;}
  const m=z.match(/(?:(.*):|^)(true|\d+)(?::(.*)|$)/);
  if(m){const path=m[1]===undefined?kind+"/":m[1]+"/",ext=m[3]===undefined?".mp3":"."+m[3],base=id+(nameSuffix?"_"+nameSuffix:"");
   if(m[2]==="true")add(path,ext,base);else{const count=Number(m[2]);if(count>100){gaps.add("unbounded-audio-count");return}for(let i=1;i<=count;i++)add(path,ext,base+i);}return;}
  let path=kind+"/",stem=z,ext=".mp3",pi=z.lastIndexOf("/");if(pi!==-1){path=z.slice(0,pi+1);stem=z.slice(pi+1);}
  const ei=stem.lastIndexOf(".");if(ei!==-1){ext=stem.slice(ei);stem=stem.slice(0,ei);}
  if(pi===-1&&ei===-1){ref(stem);return}add(path,ext,stem);
 }
 visit(audioInfo);return {files:[...new Map(files.map(f=>[f.path,f])).values()],gaps:[...gaps].sort()};
}
const children=new Map();for(const [id,rs] of skills)for(const r of rs)if(r.parentId)put(children,r.parentId,id);
const rows=[];for(const h of heroes){
 const ids=h.skillIds??[],nested=new Set();const walk=id=>{for(const n of children.get(id)??[])if(!nested.has(n)){nested.add(n);walk(n)}};ids.forEach(walk);
 for(const [kind,id,parent] of [["die",h.id,null],...ids.map(id=>["skill",id,null]),...[...nested].filter(id=>!ids.includes(id)).map(id=>["skill",id,skills.get(id)?.[0]?.parentId??null])]){
  let r=resolve(kind,id,h,undefined);
  const voiceOnly=kind==="skill"&&r.files.length===0&&!r.gaps.length&&[...voiceKeys.keys()].some(k=>k.startsWith("#"+id)&&/^[0-9]*$/.test(k.slice(id.length+1)));
  rows.push({sourceCommit,characterId:h.id,characterPack:h.pack,hp:h.hp,skillClass:parent?"subSkill":kind==="skill"?"printed":null,parentSkillId:parent,skillId:kind==="skill"?id:null,kind,characterSource:source(h),skillSources:kind==="skill"?(skills.get(id)??[]).map(source):[],state:r.gaps.length?"hold":r.files.length?"static-candidate":voiceOnly?"voice-keys-without-routing":"no-route",gaps:r.gaps,paths:r.files,actualPlayback:false,formalAcceptance:false,rights});
 }
}
const counts={};for(const r of rows)counts[r.state]=(counts[r.state]??0)+1;
const summary={metadataFiles:meta.length,parseProblems:unknown.length,characters:heroes.length,uniqueCharacterIds:heroMap.size,charactersUnknownSkills:heroes.filter(h=>!h.skillIds).length,skillDeclarations:[...skills.values()].reduce((n,x)=>n+x.length,0),uniqueSkillIds:skills.size,uniqueVoiceKeys:voiceKeys.size,rows:rows.length,states:counts,matchedPathRows:rows.filter(r=>r.paths.length&&r.paths.every(p=>p.pathPresent)).length,uniqueMatchedFiles:new Set(rows.flatMap(r=>r.paths.filter(p=>p.pathPresent).map(p=>p.path))).size,treeFiles:audio.size,approved:0,rightsConfirmedFromSource:0};
summary.staticWithVoiceKey=rows.filter(r=>r.state==="static-candidate"&&r.paths.every(p=>p.voiceKeySource.length)).length;
summary.subSkillRows=rows.filter(r=>r.skillClass==="subSkill").length;
summary.holdReasons=Object.fromEntries([...new Set(rows.flatMap(r=>r.gaps))].sort().map(g=>[g,rows.filter(r=>r.gaps.includes(g)).length]));
const index={schema:"opensha-noname-voice-metadata/2",sourceCommit,scope:"Noname internal character/skill IDs, base single-character no-skin; no runtime execution, protected media bytes or raw subtitle text",rights,summary,unknown,unresolvedCharacters:heroes.filter(h=>!h.skillIds).map(h=>({characterId:h.id,characterPack:h.pack,characterSource:source(h),reason:"skill-list-not-static"})),rows};
return index;
}
function gitTree(repo,sourceCommit){
 if(!isSha(sourceCommit))throw Error("Full source commit required");
 const git=(args)=>execFileSync("git",["-C",repo,...args],{maxBuffer:32*1024*1024});
 if(git(["rev-parse",sourceCommit+"^{commit}"]).toString().trim()!==sourceCommit)throw Error("Source commit mismatch");
 return git(["ls-tree","-r","-z",sourceCommit]).toString().split("\0").filter(Boolean).map(l=>{const [h,path]=l.split("\t"),[mode,type,sha]=h.split(" ");return {mode,type,sha,path};});
}
module.exports={buildIndex,gitTree,EXACT_UPSTREAM};
if(require.main===module){
 const [repo,out,sourceCommit=EXACT_UPSTREAM,attest]=process.argv.slice(2);
 if(!repo||!out||attest&&attest!=="--user-attested-skill-die"){console.error("usage: node --expose-internals noname-media-index.cjs <bare repo> <private index output> [exact commit] [--user-attested-skill-die]");process.exit(2);}
 const tree=gitTree(repo,sourceCommit),index=buildIndex({tree,sourceCommit,userAttested:attest==="--user-attested-skill-die",readMetadata:x=>execFileSync("git",["-C",repo,"cat-file","blob",x.sha],{maxBuffer:32*1024*1024}).toString("utf8")});
 fs.writeFileSync(out,JSON.stringify(index)+ "\n",{flag:"wx"});
 console.log(JSON.stringify({sourceCommit,summary:index.summary,parseProblems:index.unknown.length}));
}
