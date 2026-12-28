// SPDX-License-Identifier: GPL-3.0-only
import type {Game,Match,Perspective,Seat,CardId} from "../../engine/index.ts";
import {createReadQuery,type CardType} from "./read-query.ts";
import {createRoleReadQuery,type SourceLifeScope} from "./role-read-query.ts";
import {createPhysicalAttributeReadQuery,type FaceBinding} from "./attribute-read-query.ts";
import {createStaticCardFilterQuery,type StaticScope} from "./static-filter-read-query.ts";
import {readPhysicalFaceManifest} from "./attribute-read-source-bindings.mjs";
import rawRegistry from "./read-capabilities.json" with {type:"json"};
type Api={checkState:(g:Game)=>void;perspective:(g:Game,viewer:Seat)=>Perspective};
type Evidence=Readonly<{sourceCommit:string;nativeCommit:string;nativeTree:string;physicalManifestBytes?:Uint8Array;lifeScope?:SourceLifeScope;printedScope?:StaticScope}>;
const family={"基本":"basic","锦囊":"trick","延时":"delay","装备":"equip"} as const;
const plain=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&Object.getPrototypeOf(x)===Object.prototype;
function deepFreeze<T>(obj:T):T{if(obj&&typeof obj==="object"){for(const v of Object.values(obj))deepFreeze(v);Object.freeze(obj);}return obj;}
export const readCapabilities=deepFreeze(rawRegistry);
type CapabilityEntry=Readonly<{route:"static-card"|"physical-card"|"physical-attribute"|"role-life";sourceSignature:string;normalizedFields:readonly string[];proofs:readonly string[];requiresPhysicalManifest?:boolean}&Record<string,unknown>>;
const caps=readCapabilities.capabilities as unknown as Readonly<Record<string,CapabilityEntry>>;
const knownHold:Readonly<Record<string,string>>=readCapabilities.alwaysHold;
type Description={status:"hold";reason:string;productionEligible:false}|{status:"bounded-shape-candidate";sourceOccurrenceApproved:false;productionEligible:false;capability:CapabilityEntry};
export function describeReadCapability(op:unknown):Description{
 if(typeof op!=="string")return {status:"hold",reason:"unknown-source-read-operation",productionEligible:false};
 if(Object.hasOwn(knownHold,op))return {status:"hold",reason:knownHold[op],productionEligible:false};
 if(!Object.hasOwn(caps,op))return {status:"hold",reason:"unknown-source-read-operation",productionEligible:false};
 return {status:"bounded-shape-candidate",sourceOccurrenceApproved:false,productionEligible:false,capability:caps[op]};
}
const decorate=(op:string|null,proofRefs:readonly string[],r:Record<string,unknown>)=>({...r,capability:op,capabilityDomainProofRefs:proofRefs,sourceOccurrenceApproved:false,productionEligible:false});
const held=(op:string|null,reason:string,proofRefs:readonly string[]=[])=>decorate(op,proofRefs,{status:"hold",reason});
/** Single trusted-host entry. Never instantiate with an untrusted viewer, arbitrary native
 * state or scopes asserted by source skill code. No execution authority is returned.
 */
export function createNonameReadRouter(api:Api,readMatch:()=>Match,viewer:Seat,matchKey:string,secretHex:string,evidence?:Evidence){
 const m=readMatch(),g=m.state;
 if(!Number.isSafeInteger(viewer)||!g.players[viewer]||typeof matchKey!=="string"||!matchKey||!/^[a-f0-9]{64}$/.test(secretHex))throw Error("invalid authenticated read-router context");
 const pinned=evidence?.sourceCommit===readCapabilities.sourceCommit&&evidence.nativeCommit===readCapabilities.nativeCommit&&evidence.nativeTree===readCapabilities.nativeTree;
 // No arbitrary manifest hash from a skill or query; only the exact independently green digest.
 const bytes=evidence?.physicalManifestBytes;let faces:ReadonlyMap<CardId,FaceBinding>|undefined,manifestStatus="missing";
 if(bytes!==undefined&&pinned){
  try{faces=readPhysicalFaceManifest(bytes,readCapabilities.sourcePhysicalManifest.sha256,g.scenario.cards) as ReadonlyMap<CardId,FaceBinding>;manifestStatus="bound";}catch{manifestStatus="invalid";}
 }
 const types=new Map<CardId,CardType>();
 for(const id of faces?.keys()??[]){const f=g.scenario.cards[id]?.family;if(f&&Object.hasOwn(family,f))types.set(id,family[f]);}
 const life=evidence?.lifeScope?Object.freeze({...evidence.lifeScope}):undefined;
 const printed=evidence?.printedScope?Object.freeze({...evidence.printedScope}):undefined;
 const printOk=printed?.schema==="noname-printed-physical-face/1"&&printed.sourceCommit===readCapabilities.sourceCommit&&printed.noRawFaceMutation===true&&printed.noExplicitColorOverride===true;
 const actual=()=>m; // domain adapters capture exactly this immutable native snapshot
 let physical:ReturnType<typeof createReadQuery>|undefined,attributes:ReturnType<typeof createPhysicalAttributeReadQuery>|undefined,role:ReturnType<typeof createRoleReadQuery>|undefined,staticCards:ReturnType<typeof createStaticCardFilterQuery>|undefined;
 function query(input:unknown){
  if(readMatch().state!==g)return held(null,"stale-native-snapshot");
  if(!pinned)return held(null,"unproved-source-native-revision");
  if(!plain(input)||typeof input.op!=="string")return held(null,"invalid-typed-read-query");
  const op=input.op;
  const d=describeReadCapability(op);
  if(d.status!=="bounded-shape-candidate")return held(Object.hasOwn(knownHold,op)?op:null,d.reason??"unknown-source-read-operation");
  const cap=d.capability,proofRefs=cap.proofs as readonly string[];
  if(!Object.keys(input).every(k=>cap.normalizedFields.includes(k)))return held(op,"invalid-normalized-source-signature",proofRefs);
  const needsManifest=cap.requiresPhysicalManifest===true||cap.route==="static-card"&&input.filter!==undefined;
  if(needsManifest&&manifestStatus!=="bound")return held(op,manifestStatus==="invalid"?"invalid-pinned-physical-manifest":"missing-pinned-physical-manifest",proofRefs);
  // For all raw type/attribute queries, use a narrower single explicit player=false overload.
  if(cap.route==="physical-attribute"||op==="get.type"||op==="get.type2"){
   if(input.player!==false)return held(op,"source-owner-modifier-context-unproved",proofRefs);
   if(!printOk)return held(op,"unproved-source-printed-face-scope",proofRefs);
  }
  // Normalized IR only: methods/arguments are evaluated by exact proven existing adapters.
  let result:Record<string,unknown>;
  if(cap.route==="physical-card"){physical??=createReadQuery(api,actual,viewer,matchKey,secretHex,types);result=physical.query(input);}
  else if(cap.route==="physical-attribute"){attributes??=createPhysicalAttributeReadQuery(api,actual,viewer,matchKey,secretHex,faces,printed);result=attributes.query(input);}
  else if(cap.route==="role-life"){role??=createRoleReadQuery(api,actual,viewer,life);result=role.query(input);}
  else if(cap.route==="static-card"){staticCards??=createStaticCardFilterQuery(api,actual,viewer,matchKey,secretHex,faces,printed);result=staticCards.query(input);}
  else return held(op,"unknown-domain-route",proofRefs);
  if(readMatch().state!==g)return held(op,"stale-native-snapshot",proofRefs);
  return decorate(op,proofRefs,result);
 }
 return Object.freeze({schema:"opensha-noname-read-router/1",revision:g.revision,manifestStatus,query,describe:describeReadCapability});
}
