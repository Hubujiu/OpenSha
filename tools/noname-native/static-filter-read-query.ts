// SPDX-License-Identifier: GPL-3.0-only
import {createHmac} from "node:crypto";
import type {Game,Match,Perspective,Seat,CardId} from "../../engine/index.ts";
import {createReadQuery,type CardRef,type CardType} from "./read-query.ts";
import {createPhysicalAttributeReadQuery,type FaceBinding,type PrintedFaceScope} from "./attribute-read-query.ts";
type Field="name"|"type"|"suit"|"color"|"number";
type Scalar=string|number;
export type StaticFilter=string|readonly string[]|Readonly<Partial<Record<Field,Scalar|readonly Scalar[]>>>;
export type StaticQuery={op:"player.countCards"|"player.getCards"|"player.hasCard"|"player.hasCards";seat:Seat;zones?:string;filter?:StaticFilter;orderSensitive?:boolean};
export type StaticScope=Readonly<PrintedFaceScope&{noOwnerSuitNumberModifiers:boolean}>;
type Api={checkState:(g:Game)=>void;perspective:(g:Game,viewer:Seat)=>Perspective};
type Result={status:"ok";kind:"count";count:number}|{status:"ok";kind:"cards";cards:readonly CardRef[];order:"native-custody-order-not-source-DOM-order"}|{status:"ok";kind:"exists";value:boolean}|{status:"hold";reason:string};
const hold=(reason:string):Result=>({status:"hold",reason});
const plain=(r:unknown):r is Record<string,unknown>=>!!r&&typeof r==="object"&&Object.getPrototypeOf(r)===Object.prototype;
const fields=["name","type","suit","color","number"] as const;
const enums={type:new Set(["basic","trick","delay","equip"]),suit:new Set(["spade","heart","club","diamond"]),color:new Set(["red","black"])};
const family={"基本":"basic","锦囊":"trick","延时":"delay","装备":"equip"} as const;
/** Trusted host on exact current native match and independently verified source physical
 * bindings / modifier facts. Never accepts source callback, state, caller-chosen viewer,
 * raw CardID or an asserted scope in a query request.
 */
export function createStaticCardFilterQuery(api:Api,readMatch:()=>Match,viewer:Seat,matchKey:string,secretHex:string,trustedFaceBindings?:ReadonlyMap<CardId,FaceBinding>,scope?:StaticScope){
 const m=readMatch(),g=m.state,view=api.perspective(g,viewer);
 const bindings=new Map<CardId,FaceBinding>();for(const [id,b] of trustedFaceBindings??[])bindings.set(id,Object.freeze({...b}));
 const sourceNames=new Set([...bindings.values()].map(b=>b.sourceCardId));
 const typed=new Map<CardId,CardType>();for(const id of bindings.keys()){const f=g.scenario.cards[id]?.family;if(f&&Object.hasOwn(family,f))typed.set(id,family[f]);}
 const base=createReadQuery(api,readMatch,viewer,matchKey,secretHex,typed);
 const attrs=createPhysicalAttributeReadQuery(api,readMatch,viewer,matchKey,secretHex,bindings,scope);
 const publicIds=new Map<string,CardId>();
 for(const p of view.players)for(const id of [...Object.values(p.equipment).filter((x):x is CardId=>x!==undefined),...p.delays.map(d=>d.card)]){
  const token=createHmac("sha256",Buffer.from(secretHex,"hex")).update(JSON.stringify(["opensha-query-card/1",matchKey,g.revision,viewer,id])).digest("hex");
  publicIds.set(token,id);
 }
 const rawScope=scope?.schema==="noname-printed-physical-face/1"&&scope.sourceCommit==="8bacf20aa4be118c50b573678a53b12bf7e34280"&&scope.noRawFaceMutation===true&&scope.noExplicitColorOverride===true;
 const noOwnerMods=scope?.noOwnerSuitNumberModifiers===true;
 function compile(value:unknown):Map<Field,Set<Scalar>>|null{
  const f=typeof value==="string"||Array.isArray(value)?{name:value}:value;
  if(!plain(f)||Object.keys(f).length===0||!Object.keys(f).every(k=>fields.includes(k as Field)))return null;
  const out=new Map<Field,Set<Scalar>>();
  for(const k of fields){if(!Object.hasOwn(f,k))continue;const vals=Array.isArray(f[k])?f[k] as unknown[]:[f[k]];
   const valid=vals.every(v=>k==="number"?Number.isSafeInteger(v)&&(v as number)>=1&&(v as number)<=13:typeof v==="string"&&(k==="name"?sourceNames.has(v):enums[k].has(v)));
   if(!valid)return null;out.set(k,new Set(vals as Scalar[]));
  }
  return out;
 }
 function query(input:unknown):Result{
  if(readMatch().state!==g)return hold("stale-native-snapshot");
  if(!plain(input)||!["player.countCards","player.getCards","player.hasCard","player.hasCards"].includes(input.op as string)||
    !Object.keys(input).every(k=>["op","seat","zones","filter","orderSensitive"].includes(k))||!Number.isSafeInteger(input.seat)||!view.players[input.seat as number]||
    input.orderSensitive!==undefined&&typeof input.orderSensitive!=="boolean")return hold("invalid-typed-static-query");
  const list=input.op==="player.getCards",exists=input.op==="player.hasCards"||input.op==="player.hasCard",p=view.players[input.seat as number],zones=input.zones??"h";
  if(input.orderSensitive===true)return hold("source-DOM-order-unproved");
  if(input.filter===undefined){
   const r=base.query({op:list?"player.getCards":"player.countCards",seat:p.seat,zones});
   if(r.status==="hold")return r;
   if(list&&r.kind==="cards")return r;
   if(r.kind==="count")return exists?{status:"ok",kind:"exists",value:r.count>0}:r;
   return hold("unsupported-native-query-result");
  }
  if(typeof zones!=="string"||!/^[ej]+$/.test(zones))return hold("filtered-hand-or-special-zone-held");
  if(!rawScope)return hold("unproved-source-printed-face-scope");
  const spec=compile(input.filter);if(!spec)return hold("unsupported-dynamic-or-unbound-literal-filter");
  if([...spec.keys()].some(k=>["suit","color","number"].includes(k))&&!noOwnerMods)return hold("source-owner-modifiers-unproved");
  // The original declaration's getCardName gives viewAs priority in j.
  // No virtual/domain conversion mapping can be inferred from native local strings.
  if(zones.includes("j")&&p.delays.some(d=>d.as!==undefined))return hold("source-judgement-viewAs-unproved");
  const r=base.query({op:"player.getCards",seat:p.seat,zones});
  if(r.status==="hold")return r;if(r.kind!=="cards")return hold("unsupported-native-query-result");
  const accepted:CardRef[]=[];
  for(const ref of r.cards){
   const id=publicIds.get(ref.token),b=id===undefined?undefined:bindings.get(id);
   if(!b)return hold("unproved-physical-source-face-binding");
   // #213 independently validates the exact raw tuple binding even for name-only.
   const raw=attrs.query({op:"get.number",card:ref,player:false});
   if(raw.status!=="ok")return raw;
   let matched=true;
   for(const [key,values] of spec){
    let v:Scalar;
    if(key==="name")v=b.sourceCardId;
    else if(key==="type"){const t=base.query({op:"get.type",card:ref,player:false});if(t.status!=="ok")return t;if(t.kind!=="type")return hold("unsupported-native-query-result");v=t.type;}
    else {const a=attrs.query({op:"get."+key,card:ref,player:false});if(a.status!=="ok")return a;v=a.value;}
    if(!values.has(v))matched=false;
   }
   if(matched)accepted.push(ref);
  }
  if(list)return {status:"ok",kind:"cards",cards:accepted,order:"native-custody-order-not-source-DOM-order"};
  return exists?{status:"ok",kind:"exists",value:accepted.length>0}:{status:"ok",kind:"count",count:accepted.length};
 }
 return Object.freeze({revision:g.revision,query});
}
