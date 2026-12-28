// SPDX-License-Identifier: GPL-3.0-only
import {createHmac} from "node:crypto";
import type {Game,Match,Perspective,Seat,CardId} from "../../engine/index.ts";
import {createReadQuery,type CardRef} from "./read-query.ts";
export type SourceSuit="spade"|"heart"|"club"|"diamond";
export type FaceBinding=Readonly<{id:CardId;sourceCommit:string;sourceBlob:string;listIndex:number;sourceCardId:string;suit:SourceSuit;number:number;nature:string|null}>;
export type PrintedFaceScope=Readonly<{schema:"noname-printed-physical-face/1";sourceCommit:"8bacf20aa4be118c50b573678a53b12bf7e34280";noRawFaceMutation:true;noExplicitColorOverride:true}>;
export type AttrQuery={op:"get.suit"|"get.color"|"get.number";card:CardRef;player:false};
export type AttributeResult={status:"ok";kind:"suit";value:SourceSuit}|{status:"ok";kind:"color";value:"red"|"black"}|{status:"ok";kind:"number";value:number}|{status:"hold";reason:string};
type Api={checkState:(g:Game)=>void;perspective:(g:Game,viewer:Seat)=>Perspective};
const suitMap=Object.freeze({"♠":"spade","♥":"heart","♣":"club","♦":"diamond"} as const);
const SOURCE="8bacf20aa4be118c50b573678a53b12bf7e34280";
const LIST_BLOBS=new Set(["2a01668b8d45ca5d0ced2ba5e91fc9d63dd54af8","720fb12ba4ecccd52aa8799a6ec51e39a1ebed51"]);
const hold=(reason:string):AttributeResult=>({status:"hold",reason});
const plain=(r:unknown):r is Record<string,unknown>=>!!r&&typeof r==="object"&&Object.getPrototypeOf(r)===Object.prototype;
/** Extension of the #204 immutable visible physical capability, not a global card ID lookup.
 * trustedFaceBindings and scope must come from independently verified source/deck binding
 * and source context, not from arbitrary skill input or user-visible request.
 */
export function createPhysicalAttributeReadQuery(api:Api,readMatch:()=>Match,viewer:Seat,matchKey:string,secretHex:string,trustedFaceBindings?:ReadonlyMap<CardId,FaceBinding>,scope?:PrintedFaceScope){
 const m=readMatch(),g=m.state;
 const base=createReadQuery(api,readMatch,viewer,matchKey,secretHex);
 const v=api.perspective(g,viewer),bindings=new Map<CardId,FaceBinding>(),slots=new Set<string>();
 for(const [id,b] of trustedFaceBindings??[]){
  const slot=b.sourceBlob+":"+b.listIndex;
  if(slots.has(slot)||id!==b.id)throw Error("duplicate or mismatched trusted physical source slot");
  slots.add(slot);bindings.set(id,Object.freeze({...b}));
 }
 // Clone only currently visible entity references. No access to foreign hand custody or deck ordering.
 const visible=[...v.hand,...v.players.flatMap(p=>[...Object.values(p.equipment).filter((id):id is CardId=>id!==undefined),...p.delays.map(d=>d.card)]),...v.discardPile,...v.market];
 const tokenIndex=new Map<string,CardId>();
 for(const id of visible){
  const token=createHmac("sha256",Buffer.from(secretHex,"hex")).update(JSON.stringify(["opensha-query-card/1",matchKey,g.revision,viewer,id])).digest("hex");
  tokenIndex.set(token,id);
 }
 const sourceOk=scope?.schema==="noname-printed-physical-face/1"&&scope.sourceCommit===SOURCE&&scope.noRawFaceMutation===true&&scope.noExplicitColorOverride===true;
 function query(input:unknown):AttributeResult{
  if(readMatch().state!==g)return hold("stale-native-snapshot");
  if(!sourceOk)return hold("unproved-source-printed-face-scope");
  if(!plain(input)||!Object.keys(input).every(k=>["op","card","player"].includes(k))||!["get.suit","get.color","get.number"].includes(input.op as string))return hold("invalid-typed-attribute-query");
  // Original get.suit/get.number invokes owner modifiers unless explicit false.
  if(input.player!==false)return hold("source-owner-modifier-context-unproved");
  const authorized=base.query({op:"get.position",card:input.card,ordering:true});
  if(authorized.status!=="ok")return hold(authorized.reason);
  const card=input.card;if(!plain(card)||typeof card.token!=="string")return hold("card-not-visible-in-query-scope");
  const id=tokenIndex.get(card.token);if(id===undefined)return hold("card-not-visible-in-query-scope");
  const raw=g.scenario.cards[id],binding=bindings.get(id);
  const printedSuit=raw?.suit&&Object.hasOwn(suitMap,raw.suit)?suitMap[raw.suit]:undefined;
  const printedNature=raw?.effect.kind==="attack"&&raw.effect.nature!=="normal"?raw.effect.nature:null;
  if(!binding||binding.id!==id||binding.sourceCommit!==SOURCE||!LIST_BLOBS.has(binding.sourceBlob)||
    !Number.isSafeInteger(binding.listIndex)||binding.listIndex<0||typeof binding.sourceCardId!=="string"||!binding.sourceCardId||
    !printedSuit||binding.suit!==printedSuit||!Number.isSafeInteger(raw.rank)||raw.rank<1||raw.rank>13||binding.number!==raw.rank||binding.nature!==printedNature)
    return hold("unproved-physical-source-face-binding");
  if(input.op==="get.suit")return {status:"ok",kind:"suit",value:printedSuit};
  if(input.op==="get.color")return {status:"ok",kind:"color",value:printedSuit==="spade"||printedSuit==="club"?"black":"red"};
  return {status:"ok",kind:"number",value:raw.rank};
 }
 return Object.freeze({revision:g.revision,query});
}
