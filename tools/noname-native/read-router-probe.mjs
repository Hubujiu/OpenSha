// SPDX-License-Identifier: GPL-3.0-only
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {pathToFileURL,fileURLToPath} from "node:url";
import {createNonameReadRouter,readCapabilities,describeReadCapability} from "./read-router.ts";
import {createReadQuery} from "./read-query.ts";
import {createRoleReadQuery} from "./role-read-query.ts";
import {createPhysicalAttributeReadQuery} from "./attribute-read-query.ts";
import {createStaticCardFilterQuery} from "./static-filter-read-query.ts";
import {buildPhysicalFaceManifest,readPhysicalFaceManifest} from "./attribute-read-source-bindings.mjs";
const SOURCE=readCapabilities.sourceCommit,NATIVE=readCapabilities.nativeCommit,TREE=readCapabilities.nativeTree;
const sourceRepo=resolve(process.argv[2]),nativeRepo=resolve(process.argv[3]),base=fileURLToPath(new URL("../../",import.meta.url));
const git=(r,as)=>execFileSync("git",["-C",r,...as],{encoding:"utf8"}).trim();
assert.equal(git(sourceRepo,["rev-parse",SOURCE+"^{commit}"]),SOURCE);assert.equal(git(nativeRepo,["rev-parse","HEAD"]),NATIVE);assert.equal(git(nativeRepo,["rev-parse","HEAD^{tree}"]),TREE);assert.equal(git(nativeRepo,["status","--porcelain"]),"");
const blob=raw=>createHash("sha1").update("blob "+raw.length+"\0").update(raw).digest("hex");
let exactCodeBlobs=0,exactReceipts=0;
for(const p of Object.values(readCapabilities.proofs)){
 assert.equal(p.sourceCommit,SOURCE);assert.equal(p.nativeCommit,NATIVE);
 for(const [path,sha] of Object.entries(p.codeBlobs)){assert.equal(blob(readFileSync(resolve(base,path))),sha,path);exactCodeBlobs++;}
 const raw=readFileSync(resolve(base,p.receiptPath));assert.equal(blob(raw),p.receiptBlob);
 const d=JSON.parse(raw);assert.equal(d.candidateCommit,p.verifiedCode);assert.equal(d.candidateTree,p.verifiedTree);assert.equal(d.actualWorkflow.runId,p.runId);assert.equal(d.actualWorkflow.jobId,p.jobId);assert.equal(d.actualWorkflow.status,"success");assert.equal(d.productionEligible,false);exactReceipts++;
}
assert.equal(exactCodeBlobs,5);assert.equal(exactReceipts,4);assert.equal(Object.keys(readCapabilities.capabilities).length,19);assert.equal(Object.keys(readCapabilities.alwaysHold).length,12);
assert.deepEqual(describeReadCapability("player.hasCard").capability.sourceParameterOrder,["filter","zones"]);
assert.deepEqual(describeReadCapability("player.hasCards").capability.sourceParameterOrder,["zones","filter"]);
assert.equal(describeReadCapability("get.type2").capability.method,"none");
for(const op of Object.keys(readCapabilities.capabilities)){assert.equal(describeReadCapability(op).status,"bounded-shape-candidate");assert.equal(describeReadCapability(op).sourceOccurrenceApproved,false);}
for(const op of [...Object.keys(readCapabilities.alwaysHold),"player.unknown","constructor","__proto__"])assert.equal(describeReadCapability(op).status,"hold");
const api=await import(pathToFileURL(resolve(nativeRepo,"engine/index.ts"))),{identity}=await import(pathToFileURL(resolve(nativeRepo,"standard/identity.ts")));
const SC=identity(),secret="e".repeat(64),matchKey="unified-read-native",manifest=buildPhysicalFaceManifest(sourceRepo,SC.cards),bytes=Buffer.from(JSON.stringify(manifest)+"\n"),sha=createHash("sha256").update(bytes).digest("hex");
assert.equal(sha,readCapabilities.sourcePhysicalManifest.sha256);const bindings=readPhysicalFaceManifest(bytes,sha,SC.cards);assert.equal(bindings.size,161);
const lifeScope={schema:"identity-visible-life/1",noOutOrRemoved:true,noNoHp:true,logicalLinkKnown:true};
const printedScope={schema:"noname-printed-physical-face/1",sourceCommit:SOURCE,noRawFaceMutation:true,noExplicitColorOverride:true,noOwnerSuitNumberModifiers:true};
const e={sourceCommit:SOURCE,nativeCommit:NATIVE,nativeTree:TREE,physicalManifestBytes:bytes,lifeScope,printedScope};
const family={"基本":"basic","锦囊":"trick","延时":"delay","装备":"equip"},types=new Map([...bindings.keys()].map(id=>[id,family[SC.cards[id].family]]));
const domains={};for(const k of Object.keys(readCapabilities.capabilities))domains[k]={ok:0,hold:0};
const stats={matches:0,moves:0,snapshots:0,restores:0,routedComparisons:0,interop:0,hidden:0,negative:0,actualPublicPredicate:0,actualDelayType:0,actualUnbound:0};
const strip=r=>{const {capability,capabilityDomainProofRefs,sourceOccurrenceApproved,productionEligible,...rest}=r;assert.equal(sourceOccurrenceApproved,false);assert.equal(productionEligible,false);return rest;};
const held=(router,input,reason)=>{const r=router.query(input);assert.equal(r.status,"hold");if(reason)assert.equal(r.reason,reason);assert.equal(r.productionEligible,false);stats.negative++;};
function audit(m,read){
 const g=m.state;if(g.draft||g.veil)return;
 const before=api.encode(m),viewer=0,q=createNonameReadRouter(api,read,viewer,matchKey,secret,e);
 assert.equal(q.manifestStatus,"bound");
 const direct={physical:createReadQuery(api,read,viewer,matchKey,secret,types),attribute:createPhysicalAttributeReadQuery(api,read,viewer,matchKey,secret,bindings,printedScope),role:createRoleReadQuery(api,read,viewer,lifeScope),static:createStaticCardFilterQuery(api,read,viewer,matchKey,secret,bindings,printedScope)};
 function compare(input,which){const actual=q.query(input),expected=direct[which].query(input);assert.deepEqual(strip(actual),expected,input.op);domains[input.op][actual.status==="ok"?"ok":"hold"]++;stats.routedComparisons++;return actual;}
 for(const p of g.players){
  for(const op of ["player.countCards","player.hasCards","player.hasCard"]){compare({op,seat:p.seat,zones:"hej"},"static");}
  for(const op of ["player.isIn","player.isAlive","player.isDead","player.isDamaged","player.isHealthy","player.isLinked","player.getHp","player.getDamagedHp"]){
   compare({op,seat:p.seat,...(op.includes("Hp")?{raw:true}:{})},"role");
  }
  const refs=compare({op:"player.getCards",seat:p.seat,zones:"ej"},"static");
  assert.equal(refs.status,"ok");
  const ids=[...Object.values(p.equipment),...p.delays.map(x=>x.card)];
  if(ids.length&&ids.every(id=>bindings.has(id))&&!p.delays.some(d=>d.as!==undefined)){
   const b=bindings.get(ids[0]);const filter={name:b.sourceCardId,suit:b.suit,number:b.number};
   for(const op of ["player.countCards","player.getCards","player.hasCards","player.hasCard"]){const x=compare({op,seat:p.seat,zones:"ej",filter},"static");assert.equal(x.status,"ok");}
   stats.actualPublicPredicate++;
  }
 }
 const own=compare({op:"player.getCards",seat:viewer,zones:"h"},"static");assert.equal(own.status,"ok");
 const visible=[...own.cards,...g.players.flatMap(p=>q.query({op:"player.getCards",seat:p.seat,zones:"ej"}).cards??[])];
 for(const card of visible){
  // Token produced by static list is consumed by exact physical and attribute adapters unchanged.
  for(const op of ["get.owner","get.position","get.type","get.type2","get.suit","get.color","get.number"]){
   const input={op,card,...(["get.type","get.type2","get.suit","get.color","get.number"].includes(op)?{player:false}:{})};
   const r=compare(input,["get.suit","get.color","get.number"].includes(op)?"attribute":"physical");
   if(op==="get.type"&&r.status==="hold")stats.actualUnbound++;
   if(op==="get.type"&&r.status==="ok"&&r.type==="delay"){const folded=compare({op:"get.type2",card,player:false},"physical");assert.equal(folded.type,"trick");stats.actualDelayType++;}
  }
  stats.interop++;
  held(q,{op:"get.suit",card},"source-owner-modifier-context-unproved");
  held(q,{op:"get.type2",card,player:false,method:"trick"},"invalid-normalized-source-signature");
  held(q,{op:"get.type",card});
 }
 const other=createNonameReadRouter(api,read,1,matchKey,secret,e),foreign=other.query({op:"player.getCards",seat:1,zones:"h"});
 for(const card of foreign.cards??[]){held(q,{op:"get.owner",card},"card-not-visible-in-query-scope");held(q,{op:"get.number",card,player:false},"card-not-visible-in-query-scope");stats.hidden+=2;}
 held(q,{op:"player.getCards",seat:1,zones:"h"});
 held(q,{op:"player.hasCards",seat:1,zones:"h",filter:{type:"basic"}},"filtered-hand-or-special-zone-held");
 held(q,{op:"player.getCards",seat:viewer,zones:"h",filter:"sha"},"filtered-hand-or-special-zone-held");
 held(q,{op:"player.getCards",seat:viewer,zones:"e",filter:()=>{throw Error("must not execute");}},"unsupported-dynamic-or-unbound-literal-filter");
 held(q,{op:"player.getCards",seat:viewer,zones:"e",filter:{type:"equip"},orderSensitive:true},"source-DOM-order-unproved");
 for(const op of [...Object.keys(readCapabilities.alwaysHold),"player.unknown","__proto__"])held(q,{op,seat:viewer});
 held(q,{op:"player.getHp",seat:viewer,viewer:1},"invalid-normalized-source-signature");
 const missing=createNonameReadRouter(api,read,viewer,matchKey,secret,{...e,physicalManifestBytes:undefined});
 assert.equal(missing.manifestStatus,"missing");assert.equal(missing.query({op:"player.countCards",seat:1,zones:"h"}).status,"ok");
 held(missing,{op:"player.hasCard",seat:viewer,zones:"e",filter:"sha"},"missing-pinned-physical-manifest");
 const invalid=createNonameReadRouter(api,read,viewer,matchKey,secret,{...e,physicalManifestBytes:Buffer.concat([bytes,Buffer.from(" ")])});
 assert.equal(invalid.manifestStatus,"invalid");held(invalid,{op:"player.getCards",seat:viewer,zones:"ej",filter:{type:"equip"}},"invalid-pinned-physical-manifest");
 const missingMods=createNonameReadRouter(api,read,viewer,matchKey,secret,{...e,printedScope:{...printedScope,noOwnerSuitNumberModifiers:false}});
 held(missingMods,{op:"player.hasCards",seat:viewer,zones:"e",filter:{suit:"heart"}},"source-owner-modifiers-unproved");
 const missingLife=createNonameReadRouter(api,read,viewer,matchKey,secret,{...e,lifeScope:undefined});
 held(missingLife,{op:"player.isIn",seat:viewer},"unproved-source-or-native-life-scope");
 const badRevision=createNonameReadRouter(api,read,viewer,matchKey,secret,{...e,nativeCommit:"0".repeat(40)});
 held(badRevision,{op:"player.countCards",seat:viewer,zones:"h"},"unproved-source-native-revision");
 if(own.cards[0]){
  const card=own.cards[0],noScope=createNonameReadRouter(api,read,viewer,matchKey,secret,{...e,printedScope:undefined});
  held(noScope,{op:"get.number",card,player:false},"unproved-source-printed-face-scope");
  held(q,{op:"get.number",card:{kind:"virtual",token:card.token},player:false},"card-not-visible-in-query-scope");
 }
 const restored=api.restore(SC,before),cold=createNonameReadRouter(api,()=>restored,viewer,matchKey,secret,e);
 assert.deepEqual(cold.query({op:"player.getCards",seat:viewer,zones:"h"}),own);
 for(const card of own.cards)assert.deepEqual(cold.query({op:"get.number",card,player:false}),q.query({op:"get.number",card,player:false}));
 assert.equal(api.encode(m),before,"unified route mutated actual match");stats.snapshots++;stats.restores++;
 return q;
}
for(const seed of [0,1]){
 let m=api.newMatch(SC,seed),prev=null,seen=-1;
 while(m.state.prompt&&m.state.result===null&&m.state.revision<1400){
  const g=m.state,q=g.prompt,v=api.perspective(g,q.actor);
  if(!g.draft&&!g.veil&&g.revision%12===0&&seen!==g.revision){prev=audit(m,()=>m);seen=g.revision;}
  let action=api.chooseBotAction(v);
  if(q.kind==="play"){const special=v.actions.find(x=>x.type==="play"&&["装备","延时"].includes(g.scenario.cards[x.card]?.family));if(special)action=special;}
  m=api.submit(m,action);api.checkState(m.state);stats.moves++;
  if(prev){held(prev,{op:"player.countCards",seat:0,zones:"h"},"stale-native-snapshot");prev=null;}
 }
 assert.notEqual(m.state.result,null);audit(m,()=>m);stats.matches++;
}
assert.ok(Object.values(domains).every(x=>x.ok>0),"every registered route must be actually exercised");
assert.ok(stats.actualPublicPredicate>0&&stats.interop>0&&stats.hidden>0&&stats.actualDelayType>0);
console.log(JSON.stringify({schema:"opensha-read-router-combination-receipt/1",sourceCommit:SOURCE,nativeCommit:NATIVE,nativeTree:TREE,manifestSha256:sha,exactCodeBlobs,exactReceipts,registeredBoundedOperationDomains:Object.keys(domains).length,knownHeldOperations:Object.keys(readCapabilities.alwaysHold).length,domains,...stats,originalReceiptsReused:true,sourceOccurrenceApproved:false,productionEligible:false,mediaReads:0}));
