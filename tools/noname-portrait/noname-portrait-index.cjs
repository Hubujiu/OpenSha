// Metadata only: no image blob readers, no image download, no original art reproduction.
const fs=require("node:fs"),{execFileSync}=require("node:child_process"),{createHash}=require("node:crypto"),acorn=require("internal/deps/acorn/acorn/dist/acorn");
const EXACT_UPSTREAM="8bacf20aa4be118c50b573678a53b12bf7e34280";
const sha=x=>typeof x==="string"&&/^[a-f0-9]{40}$/.test(x),Unknown=Symbol("unknown");
const recordPath=/^apps\/core\/character\/[^/]+\/(character|translate)\.js$/;
const imagePath=/^apps\/core\/image\/character\/[^/\\]+\.(jpg|png)$/i;
const realBlob=x=>x&&x.type==="blob"&&/^100(644|755)$/.test(x.mode)&&sha(x.sha);
function key(p){if(p.type!=="Property"||!p.key)return null;return p.key.type==="Literal"?String(p.key.value):!p.computed&&p.key.type==="Identifier"?p.key.name:null}
function properties(o){const m=new Map();if(o?.type==="ObjectExpression")for(const p of o.properties){const k=key(p);if(k!==null)m.set(k,p.value);}return m;}
function literal(n){if(n?.type==="Literal"&&["string","number","boolean"].includes(typeof n.value)||n?.type==="Literal"&&n.value===null)return n.value;if(n?.type==="ArrayExpression"){const a=n.elements.map(literal);return a.includes(Unknown)?Unknown:a;}return Unknown;}
function objectDefault(src){
 const ast=acorn.parse(src,{ecmaVersion:"latest",sourceType:"module"}),bind=new Map();
 for(const n of ast.body)if(n.type==="VariableDeclaration")for(const d of n.declarations)if(d.id.type==="Identifier")bind.set(d.id.name,d.init);
 const e=ast.body.find(n=>n.type==="ExportDefaultDeclaration")?.declaration,o=e?.type==="Identifier"?bind.get(e.name):e;
 if(o?.type!=="ObjectExpression")throw Error("unsupported-static-export");return o;
}
function gitTree(repo,commit){
 if(!sha(commit))throw Error("Full source commit required");
 const git=(args)=>execFileSync("git",["-C",repo,...args],{maxBuffer:32*1024*1024});
 if(git(["rev-parse",commit+"^{commit}"]).toString().trim()!==commit)throw Error("Source commit mismatch");
 return git(["ls-tree","-r","-z",commit]).toString().split("\0").filter(Boolean).map(l=>{const [h,path]=l.split("\t"),[mode,type,sha]=h.split(" ");return {mode,type,sha,path};});
}
function source(x){return {path:x.path,blob:x.sha};}
function buildPortraitIndex({tree,sourceCommit,readMetadata}){
 if(!sha(sourceCommit)||!Array.isArray(tree)||typeof readMetadata!=="function")throw Error("Exact tree/reader required");
 const image=new Map(tree.filter(x=>realBlob(x)&&imagePath.test(x.path)).map(x=>[x.path,x]));
 const meta=tree.filter(x=>realBlob(x)&&recordPath.test(x.path)),allow=new Map(meta.map(x=>[x.path,x.sha]));
 const packs=new Map(),problems=[];
 for(const f of meta){
  if(allow.get(f.path)!==f.sha)throw Error("Unapproved metadata");
  const pack=f.path.split("/")[3],kind=f.path.split("/")[4];if(!packs.has(pack))packs.set(pack,{});
  try{packs.get(pack)[kind]={source:source(f),props:properties(objectDefault(readMetadata(f))),pack};}
  catch(e){problems.push({path:f.path,reason:"metadata-parse-or-export-unsupported"});}
 }
 const rows=[];
 function targetFor(id,node){
  if(id.includes("::"))return {state:"hold",reason:"mode-specific-image",imagePath:null,aliasId:null};
  let img=null,trash=[],dynamic=false;
  if(node?.type==="ObjectExpression"){
   const p=properties(node);if(node.properties.some(x=>key(x)===null))dynamic=true;
   if(p.has("img")){const v=literal(p.get("img"));if(v===Unknown||v!==null&&typeof v!=="string")dynamic=true;else img=v;}
   if(p.has("trashBin")){const v=literal(p.get("trashBin"));if(!Array.isArray(v))dynamic=true;else trash=v;}
  }else if(node?.type==="ArrayExpression"){
   const extra=node.elements[4]?literal(node.elements[4]):[];
   if(!Array.isArray(extra))dynamic=true;else{for(const v of extra){if(typeof v==="string"&&v.startsWith("img:"))img=v.slice(4);else if(typeof v==="string")trash.push(v);}}
  }else dynamic=true;
  if(dynamic)return {state:"hold",reason:"dynamic-image-metadata",imagePath:null,aliasId:null};
  if(img){
   const candidate="apps/core/"+img.replace(/^\.\//,"");
   if(!imagePath.test(candidate))return {state:"hold",reason:"non-base-or-external-image",imagePath:null,aliasId:null};
   return {state:"candidate",reason:"explicit-img",imagePath:candidate,aliasId:null};
  }
  let alias=null;
  for(const v of trash){
   if(typeof v!=="string")continue;
   if(v.startsWith("img:")){const p="apps/core/"+v.slice(4).replace(/^\.\//,"");return imagePath.test(p)?{state:"candidate",reason:"explicit-trash-img",imagePath:p,aliasId:null}:{state:"hold",reason:"non-base-or-external-image",imagePath:null,aliasId:null};}
   if(v.startsWith("ext:")||v.startsWith("db:"))return {state:"hold",reason:"non-base-or-external-image",imagePath:null,aliasId:null};
   if(v.startsWith("mode:"))return {state:"hold",reason:"mode-specific-image",imagePath:null,aliasId:null};
   if(v.startsWith("character:")){alias=v.slice(10);break;}
  }
  const effective=alias??id,p="apps/core/image/character/"+effective+".jpg";
  if(!imagePath.test(p))return {state:"hold",reason:"invalid-base-name",imagePath:null,aliasId:alias};
  return {state:"candidate",reason:alias===null?"default-id":"explicit-character-alias",imagePath:p,aliasId:alias};
 }
 const nameCounts=new Map(),imageCounts=new Map(),identityCounts=new Map();
 for(const [pack,p] of packs){
  if(!p["character.js"])continue;
  for(const [id,node] of p["character.js"].props){
   const t=targetFor(id,node),e=t.imagePath?image.get(t.imagePath):null,val=literal(p["translate.js"]?.props.get(id));
   const displayName=typeof val==="string"?val:null,identity=JSON.stringify([pack,id]);
   identityCounts.set(identity,(identityCounts.get(identity)??0)+1);
   if(displayName)nameCounts.set(displayName,(nameCounts.get(displayName)??0)+1);
   if(e)imageCounts.set(e.path,(imageCounts.get(e.path)??0)+1);
   rows.push({sourceCommit,characterPack:pack,characterId:id,displayName,characterSource:p["character.js"].source,displayNameSource:displayName?p["translate.js"]?.source:null,
    state:t.state!=="candidate"?"hold":e?"static-reference-path":"missing-base-image",
    resolution:t.reason,aliasId:t.aliasId,candidatePath:t.imagePath,assetBlobSha:e?.sha??null,pathPresent:!!e,sourceDimensions:null,sourceRatio:null,
    noSkin:true,referenceRights:"unverified",outputRights:"not-provided",visualFidelity:"unverified",allowDistribution:false});
  }
 }
 for(const r of rows){
  r.sameDisplayNameCount=r.displayName?nameCounts.get(r.displayName):null;
  r.sharedReferenceCount=r.pathPresent?imageCounts.get(r.candidatePath):0;
  if(identityCounts.get(JSON.stringify([r.characterPack,r.characterId]))>1)r.state="hold";
 }
 const counts={};for(const r of rows)counts[r.state]=(counts[r.state]??0)+1;
 const summary={metadataFiles:meta.length,parseProblems:problems.length,characters:rows.length,states:counts,treeBaseImages:image.size,uniqueMatchedPaths:new Set(rows.filter(r=>r.pathPresent).map(r=>r.candidatePath)).size,
   sameDisplayNameGroups:[...nameCounts.values()].filter(n=>n>1).length,sameDisplayNameRows:rows.filter(r=>r.sameDisplayNameCount>1).length,sharedImageGroups:[...imageCounts.values()].filter(n=>n>1).length,sharedImageRows:rows.filter(r=>r.sharedReferenceCount>1).length,
   aliasRows:rows.filter(r=>r.aliasId!==null).length,unknownDisplayName:rows.filter(r=>r.displayName===null).length,actualImageReads:0,visualApprovals:0,distributionApprovals:0};
 return {schema:"opensha-noname-portrait-metadata/1",sourceCommit,scope:"base character without skin, exact source paths only",upstreamViewportHints:{default:[90,90],long:[90,108],fit:"cover",sourceImageDimensions:"unknown-until-authorized-local-reference"},projectProfileHints:{studioDimensions:[1024,1536],targetCardSlot:[112,160],alphaThreshold:128,marginFraction:.03},rights:{reference:"unverified",output:"not-provided",userImageAttestation:false,allowDistribution:false},summary,problems,rows};
}
function attachCanonicalNames(index,registryBytes,registrySha256){
 if(!/^[a-f0-9]{64}$/.test(registrySha256)||createHash("sha256").update(registryBytes).digest("hex")!==registrySha256)throw Error("Canonical registry digest mismatch");
 const registry=JSON.parse(registryBytes);
 if(registry.schema!=="opensha-noname-registry/1"||registry.upstream?.commit!==index.sourceCommit||!Array.isArray(registry.characters))throw Error("Canonical source mismatch");
 const m=new Map();for(const r of registry.characters){const id=JSON.stringify([r.package,r.internalId]);if(m.has(id))throw Error("Duplicate exact canonical identity");m.set(id,r);}
 let joined=0,resolvedAcross=0,conflicting=0,missing=0;
 const count=new Map();
 for(const r of index.rows){const c=m.get(JSON.stringify([r.characterPack,r.characterId]));if(!c){r.canonicalName=null;r.canonicalNameSource=null;missing++;continue;}
  joined++;r.canonicalName=typeof c.name==="string"?c.name:null;
  r.canonicalNameSource=r.canonicalName&&c.nameSource?{path:c.nameSource.path,blob:c.nameSource.blob,sha256:c.nameSource.sha256,line:c.nameSource.line,propertySha256:c.nameSource.propertySha256}:null;
  if(r.displayName===null&&r.canonicalName!==null)resolvedAcross++;
  if(r.displayName!==null&&r.canonicalName!==null&&r.displayName!==r.canonicalName)conflicting++;
  if(r.canonicalName)count.set(r.canonicalName,(count.get(r.canonicalName)??0)+1);
 }
 for(const r of index.rows)r.canonicalSameNameCount=r.canonicalName?count.get(r.canonicalName):null;
 index.canonicalJoin={registrySha256,joined,missingIdentity:missing,packageNameMissingResolved:resolvedAcross,existingNameConflicts:conflicting,canonicalNameMissing:index.rows.filter(r=>r.canonicalName===null).length,canonicalSameNameGroups:[...count.values()].filter(n=>n>1).length,canonicalSameNameRows:index.rows.filter(r=>r.canonicalSameNameCount>1).length,identityOnly:true};
 return index;
}
module.exports={buildPortraitIndex,attachCanonicalNames,gitTree,EXACT_UPSTREAM};
if(require.main===module){
 const [repo,out,sourceCommit=EXACT_UPSTREAM,registryFile,registrySha]=process.argv.slice(2);if(!repo||!out)throw Error("Usage: node --expose-internals noname-portrait-index.cjs <bare repo> <new private output> [full source commit]");
 const index=buildPortraitIndex({sourceCommit,tree:gitTree(repo,sourceCommit),readMetadata:f=>execFileSync("git",["-C",repo,"cat-file","blob",f.sha],{maxBuffer:32*1024*1024}).toString("utf8")});
 if(Boolean(registryFile)!==Boolean(registrySha))throw Error("Separate canonical registry digest required");
 if(registryFile)attachCanonicalNames(index,fs.readFileSync(registryFile),registrySha);
 fs.writeFileSync(out,JSON.stringify(index)+"\n",{flag:"wx"});console.log(JSON.stringify({sourceCommit,summary:index.summary,canonicalJoin:index.canonicalJoin??null,problems:index.problems}));
}
