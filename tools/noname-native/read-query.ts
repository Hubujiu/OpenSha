// SPDX-License-Identifier: GPL-3.0-only
import {createHmac} from "node:crypto";
import type {Game,Match,Perspective,CardId,Seat} from "../../engine/index.ts";
import {pack as fixedNativePack} from "../../standard/pack.ts";
export type CardType="basic"|"trick"|"delay"|"equip";
export type CardRef=Readonly<{kind:"physical";token:string}>;
export type Position="h"|"e"|"j"|"d"|"o";
export type TypeFilter=Readonly<{type:CardType|readonly CardType[]}>;
export type Query=
 |{op:"player.countCards";seat:Seat;zones?:string;filter?:TypeFilter}
 |{op:"player.getCards";seat:Seat;zones?:string;filter?:TypeFilter;orderSensitive?:boolean}
 |{op:"get.owner";card:CardRef;method?:null}
 |{op:"get.position";card:CardRef;ordering?:boolean}
 |{op:"get.type"|"get.type2";card:CardRef;method?:null|"trick";player?:false};
export type Result=
 |{status:"ok";kind:"count";count:number}
 |{status:"ok";kind:"cards";cards:readonly CardRef[];order:"native-custody-order-not-source-DOM-order"}
 |{status:"ok";kind:"owner";seat:Seat|null}
 |{status:"ok";kind:"position";position:Position}
 |{status:"ok";kind:"type";type:CardType}
 |{status:"hold";reason:string};
type Api={checkState:(g:Game)=>void;perspective:(g:Game,viewer:Seat)=>Perspective};
type Location={id:CardId;seat:Seat|null;zone:Position};
const types=new Set<CardType>(["basic","trick","delay","equip"]);
const family=Object.freeze({"基本":"basic","锦囊":"trick","延时":"delay","装备":"equip"} as const);
const hold=(reason:string):Result=>({status:"hold",reason});
const own=(o:object,k:string)=>Object.hasOwn(o,k);
const plain=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&Object.getPrototypeOf(x)===Object.prototype;
function strictKeys(x:Record<string,unknown>,keys:string[]){return Object.keys(x).every(k=>keys.includes(k));}
function scope(g:Game){
 return JSON.stringify(g.scenario.cards)===JSON.stringify(fixedNativePack)&&!!g.scenario.identity&&!g.scenario.contest&&!g.scenario.training&&!g.scenario.rulePack&&!g.draft&&!g.veil&&g.players.every(p=>p.seat>=0&&!p.partner&&!p.concealed&&!p.fields?.length);
}
/** Server-side only. Bind viewer/session/key to authenticated host state (not request input).
 * Result tokens are viewer-, match-, and revision-scoped, not arbitrary physical IDs.
 * Never pass state, key, or readMatch callback to an untrusted script.
 */
export function createReadQuery(api:Api,readMatch:()=>Match,viewer:Seat,matchKey:string,secretHex:string,trustedTypeBindings?:ReadonlyMap<CardId,CardType>){
 if(!Number.isSafeInteger(viewer)||typeof matchKey!=="string"||!matchKey||!/^[a-f0-9]{64}$/.test(secretHex))throw Error("invalid trusted query context");
 const m=readMatch(),g=m.state;
 if(!g.players[viewer])throw Error("unknown trusted viewer");
 api.checkState(g);
 // Only the native public/own perspective may enter the query index.
 const view=api.perspective(g,viewer);
 const verifiedTypes=new Map(trustedTypeBindings);
 const loc=new Map<string,Location>(),refs=new Map<CardId,CardRef>();
 const put=(id:CardId,seat:Seat|null,zone:Position)=>{
  if(!Number.isSafeInteger(id)||!g.scenario.cards[id]||refs.has(id))throw Error("invalid visible physical custody");
  const token=createHmac("sha256",Buffer.from(secretHex,"hex")).update(JSON.stringify(["opensha-query-card/1",matchKey,g.revision,viewer,id])).digest("hex");
  const ref=Object.freeze({kind:"physical" as const,token});refs.set(id,ref);loc.set(token,{id,seat,zone});
 };
 const scopeOk=scope(g);
 if(scopeOk){
  for(const p of view.players){
   if(p.seat===viewer)for(const id of view.hand)put(id,p.seat,"h");
   for(const id of Object.values(p.equipment))if(id!==undefined)put(id,p.seat,"e");
   for(const d of p.delays)put(d.card,p.seat,"j");
  }
  for(const id of view.discardPile)put(id,null,"d");
  // Only actual public market entries. Other resolving/veil/judging states held.
  for(const id of view.market)put(id,null,"o");
 }
 function resolve(ref:unknown){
  return plain(ref)&&strictKeys(ref,["kind","token"])&&ref.kind==="physical"&&typeof ref.token==="string" ? loc.get(ref.token):undefined;
 }
 function cardType(id:CardId):CardType|undefined{
  const f=g.scenario.cards[id]?.family;
  const t=verifiedTypes.get(id);
  return f&&own(family,f)&&t===family[f]?family[f]:undefined;
 }
 function filterType(f:unknown):(ReadonlySet<CardType>|undefined|null){
  if(f===undefined)return undefined;
  if(!plain(f)||!strictKeys(f,["type"])||!own(f,"type"))return null;
  const values=Array.isArray(f.type)?f.type:[f.type];
  if(!values.every(x=>typeof x==="string"&&types.has(x as CardType)))return null;
  return new Set(values as CardType[]);
 }
 function query(input:unknown):Result{
  if(readMatch().state!==g)return hold("stale-native-snapshot");
  if(!scopeOk)return hold("unsupported-native-scope");
  if(!plain(input)||typeof input.op!=="string")return hold("invalid-typed-query");
  if(input.op==="player.getCards"||input.op==="player.countCards"){
   const listing=input.op==="player.getCards";
   if(!strictKeys(input,listing?["op","seat","zones","filter","orderSensitive"]:["op","seat","zones","filter"])||
     !Number.isSafeInteger(input.seat)||!view.players[input.seat as number])return hold("invalid-typed-query");
   if(listing&&input.orderSensitive!==undefined&&input.orderSensitive!==false)return hold("source-DOM-order-unproved");
   const p=view.players[input.seat as number],z=input.zones??"h";
   if(typeof z!=="string"||!/^[hej]+$/.test(z))return hold("unsupported-zone-or-special");
   const zones=[...new Set(z)],f=filterType(input.filter);
   if(f===null)return hold("unsupported-dynamic-or-card-filter");
   if(zones.includes("h")&&p.seat!==viewer&&(listing||f!==undefined))return hold("hidden-hand-query");
   // Original getter resolves cardname modifiers for ordinary hand cards.
   // Until that source modifier context is proved, filtered h is not a raw face query.
   if(zones.includes("h")&&f!==undefined)return hold("source-hand-cardname-modifier-unproved");
   let n=0;const cards:CardRef[]=[];
   for(const zone of zones){
    if(zone==="h"&&p.seat!==viewer){n+=p.handSize;continue;}
    const ids=zone==="h"?view.hand:zone==="e"?Object.values(p.equipment).filter((id):id is CardId=>id!==undefined):p.delays.map(d=>d.card);
    for(const id of ids){
     const type=cardType(id);
     if(f!==undefined&&!type)return hold("unknown-physical-card-family");
     if(f!==undefined&&!f.has(type!))continue;
     const ref=refs.get(id);if(!ref)throw Error("missing visible physical ref");
     n++;if(listing)cards.push(ref);
    }
   }
   return listing?{status:"ok",kind:"cards",cards,order:"native-custody-order-not-source-DOM-order"}:{status:"ok",kind:"count",count:n};
  }
  if(input.op==="get.owner"||input.op==="get.position"||input.op==="get.type"||input.op==="get.type2"){
   const op=input.op,keys=op==="get.owner"?["op","card","method"]:op==="get.position"?["op","card","ordering"]:["op","card","method","player"];
   if(!strictKeys(input,keys))return hold("invalid-typed-query");
   const r=resolve(input.card);
   // Uniform result for guessed, foreign, stale, hidden, and unknown identities.
   if(!r)return hold("card-not-visible-in-query-scope");
   if(op==="get.owner"){
    if(input.method!==undefined&&input.method!==null)return hold("source-judging-owner-unproved");
    // Market entries are ordering, no mapped owner in stock native context.
    return {status:"ok",kind:"owner",seat:r.seat};
   }
   if(op==="get.position"){
    if(input.ordering!==undefined&&typeof input.ordering!=="boolean")return hold("invalid-typed-query");
    return {status:"ok",kind:"position",position:r.zone==="o"&&!input.ordering?"d":r.zone};
   }
   if(input.player!==undefined&&input.player!==false||input.method!==undefined&&input.method!==null&&input.method!=="trick"||op==="get.type2"&&input.method!==undefined)return hold("unsupported-type-context");
   if(r.zone==="h"&&input.player!==false)return hold("source-hand-cardname-modifier-unproved");
   const t=cardType(r.id);if(!t)return hold("unknown-physical-card-family");
   return {status:"ok",kind:"type",type:t==="delay"&&(op==="get.type2"||input.method==="trick")?"trick":t};
  }
  return hold("unsupported-query");
 }
 return Object.freeze({revision:g.revision,query});
}
