// SPDX-License-Identifier: GPL-3.0-only
// Source-only static metadata. No skill execution, external media, deck order inference or private state.
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {createRequire} from "node:module";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {writeFileSync} from "node:fs";
const require=createRequire(import.meta.url),acorn=require("internal/deps/acorn/acorn/dist/acorn");
const SOURCE="8bacf20aa4be118c50b573678a53b12bf7e34280",NATIVE="b4d4f4d220772b09362a5d91a15752358bebba99";
const PATHS=Object.freeze({"apps/core/card/standard.js":"2a01668b8d45ca5d0ced2ba5e91fc9d63dd54af8","apps/core/card/extra.js":"720fb12ba4ecccd52aa8799a6ec51e39a1ebed51"});
const types={基本:"basic",锦囊:"trick",延时:"delay",装备:"equip"},suits={"♠":"spade","♥":"heart","♣":"club","♦":"diamond"};
const sha=bytes=>createHash("sha256").update(bytes).digest("hex");
const keys=p=>p.key?.name??p.key?.value;
const prop=(o,k)=>o?.properties?.find(p=>p.type==="Property"&&keys(p)===k)?.value;
function literal(n){if(n?.type==="Literal")return n.value;if(n?.type==="ArrayExpression")return n.elements.map(literal);return undefined;}
const deckDigest=cards=>sha(JSON.stringify(cards));
function sourceBytes(sourceRepo,path,blob){
 const git=args=>execFileSync("git",["-C",sourceRepo,...args],{maxBuffer:32*1024*1024});
 if(git(["rev-parse",SOURCE+"^{commit}"]).toString().trim()!==SOURCE||git(["rev-parse",SOURCE+":"+path]).toString().trim()!==blob)throw Error("source ref/blob mismatch");
 const bytes=git(["cat-file","blob",blob]);
 if(createHash("sha1").update("blob "+bytes.length+"\0").update(bytes).digest("hex")!==blob)throw Error("source Git object mismatch");
 return bytes;
}
export function buildPhysicalFaceManifest(sourceRepo,nativeCards){
 if(!Array.isArray(nativeCards)||nativeCards.length===0)throw Error("native physical deck required");
 const defs=new Map(),list=[];
 for(const [path,blob] of Object.entries(PATHS)){
  const root=acorn.parse(sourceBytes(sourceRepo,path,blob).toString(),{ecmaVersion:"latest",sourceType:"module"}).body.find(n=>n.type==="ExportDefaultDeclaration")?.declaration;
  const card=prop(root,"card"),translate=prop(root,"translate"),ls=prop(root,"list");
  if(card?.type!=="ObjectExpression"||translate?.type!=="ObjectExpression"||ls?.type!=="ArrayExpression")throw Error("source card declaration shape");
  for(const d of card.properties){
   if(d.type!=="Property"||d.value.type!=="ObjectExpression")continue;
   const id=keys(d),type=literal(prop(d.value,"type")),label=literal(prop(translate,id));
   if(["basic","trick","delay","equip"].includes(type)&&typeof label==="string"){
    if(defs.has(id)&&defs.get(id).type!==type)throw Error("ambiguous source type declaration");
    defs.set(id,{type,label});
   }
  }
  for(const [listIndex,entry] of ls.elements.entries()){
   const tuple=literal(entry);
   if(!Array.isArray(tuple)||tuple.length<3||tuple.length>4||!Object.values(suits).includes(tuple[0])||!Number.isSafeInteger(tuple[1])||tuple[1]<1||tuple[1]>13||typeof tuple[2]!=="string"||tuple[3]!==undefined&&typeof tuple[3]!=="string")continue;
   list.push({sourceBlob:blob,listIndex,sourceCardId:tuple[2],suit:tuple[0],number:tuple[1],nature:tuple[3]??null});
  }
 }
 const used=new Set(),bindings=[],unbound=[];
 for(const [id,c] of nativeCards.entries()){
  const nature=c.effect.kind==="attack"&&c.effect.nature!=="normal"?c.effect.nature:null;
  const eligible=list.filter(r=>{
   const d=defs.get(r.sourceCardId);if(!d||d.type!==types[c.family]||r.suit!==suits[c.suit]||r.number!==c.rank||r.nature!==nature)return false;
   if(r.sourceCardId==="sha"&&nature!==null)return (nature==="fire"&&c.name==="火杀")||(nature==="thunder"&&c.name==="雷杀");
   return nature===null&&d.label===c.name;
  });
  const ids=new Set(eligible.map(r=>r.sourceCardId)),row=ids.size===1?eligible.find(r=>!used.has(r.sourceBlob+":"+r.listIndex)):null;
  if(!row){unbound.push({id,reason:ids.size>1?"ambiguous-source-face":eligible.length?"source-tuple-multiplicity-exhausted":"no-exact-source-tuple"});continue;}
  used.add(row.sourceBlob+":"+row.listIndex);bindings.push({id,sourceCommit:SOURCE,...row});
 }
 return {schema:"opensha-noname-static-physical-face-bindings/1",sourceCommit:SOURCE,nativeBaseCommit:NATIVE,sourceBlobs:PATHS,nativeDeckSha256:deckDigest(nativeCards),nativeCardCount:nativeCards.length,sourceListTupleCount:list.length,bindings,unbound,sourceDeckOrderClaim:false,productionEligible:false};
}
/** Independently pin expected raw SHA from coordinator-retained manifest, not producer input. */
export function readPhysicalFaceManifest(bytes,expectedSha,nativeCards){
 if(typeof expectedSha!=="string"||!/^[a-f0-9]{64}$/.test(expectedSha)||sha(bytes)!==expectedSha)throw Error("independent manifest digest mismatch");
 const m=JSON.parse(bytes);
 if(m.schema!=="opensha-noname-static-physical-face-bindings/1"||m.sourceCommit!==SOURCE||m.nativeBaseCommit!==NATIVE||m.nativeDeckSha256!==deckDigest(nativeCards)||m.nativeCardCount!==nativeCards.length||m.productionEligible!==false||m.sourceDeckOrderClaim!==false||JSON.stringify(m.sourceBlobs)!==JSON.stringify(PATHS)||!Array.isArray(m.bindings)||!Array.isArray(m.unbound))throw Error("manifest source/deck/scope mismatch");
 const ids=new Set(),slots=new Set(),out=new Map();
 for(const r of m.bindings){
  const c=nativeCards[r.id],slot=r.sourceBlob+":"+r.listIndex,nature=c?.effect.kind==="attack"&&c.effect.nature!=="normal"?c.effect.nature:null;
  if(!Number.isSafeInteger(r.id)||!c||ids.has(r.id)||slots.has(slot)||r.sourceCommit!==SOURCE||!Object.values(PATHS).includes(r.sourceBlob)||!Number.isSafeInteger(r.listIndex)||r.listIndex<0||r.suit!==suits[c.suit]||r.number!==c.rank||r.nature!==nature||typeof r.sourceCardId!=="string"||!r.sourceCardId)throw Error("invalid physical binding");
  ids.add(r.id);slots.add(slot);out.set(r.id,Object.freeze({...r}));
 }
 for(const r of m.unbound){if(!Number.isSafeInteger(r.id)||!nativeCards[r.id]||ids.has(r.id)||!["ambiguous-source-face","source-tuple-multiplicity-exhausted","no-exact-source-tuple"].includes(r.reason))throw Error("invalid physical hold");ids.add(r.id);}
 if(ids.size!==nativeCards.length)throw Error("incomplete physical inventory");return out;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const [sourceRepo,nativeRepo,out]=process.argv.slice(2);if(!out)throw Error("Usage: attribute-read-source-bindings.mjs BARE_SOURCE NATIVE_CODE_CHECKOUT NEW_OUTPUT");
 const git=args=>execFileSync("git",["-C",nativeRepo,...args],{encoding:"utf8"}).trim();
 if(git(["rev-parse","HEAD"])!==NATIVE||git(["rev-parse","HEAD^{tree}"])!=="625874c3a23bdf984891e8ad59e27e9ff52ce360"||git(["status","--porcelain"])!=="")throw Error("wrong native source checkout");
 const {identity}=await import(pathToFileURL(resolve(nativeRepo,"standard/identity.ts")));
 const cards=identity().cards,m=buildPhysicalFaceManifest(sourceRepo,cards),bytes=Buffer.from(JSON.stringify(m)+"\n");
 const digest=sha(bytes);readPhysicalFaceManifest(bytes,digest,cards);writeFileSync(out,bytes,{flag:"wx"});console.log(JSON.stringify({sourceCommit:SOURCE,manifestSha256:digest,nativeDeckSha256:m.nativeDeckSha256,bindings:m.bindings.length,unbound:m.unbound.length}));
}
