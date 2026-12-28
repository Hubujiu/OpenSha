// SPDX-License-Identifier: GPL-3.0-only
import type {Game,Match,Perspective,Seat} from "../../engine/index.ts";
export type RoleRead=
 |{op:"player.isIn"|"player.isAlive"|"player.isDead"|"player.isDamaged"|"player.isHealthy"|"player.isLinked";seat:Seat}
 |{op:"player.getHp"|"player.getDamagedHp";seat:Seat;raw?:boolean};
export type RoleResult={status:"ok";kind:"boolean";value:boolean}|{status:"ok";kind:"number";value:number}|{status:"hold";reason:string};
export type SourceLifeScope=Readonly<{schema:"identity-visible-life/1";noOutOrRemoved:true;noNoHp:true;logicalLinkKnown:true}>;
type Api={checkState:(g:Game)=>void;perspective:(g:Game,viewer:Seat)=>Perspective};
const hold=(reason:string):RoleResult=>({status:"hold",reason});
const b=(value:boolean):RoleResult=>({status:"ok",kind:"boolean",value});
const n=(value:number):RoleResult=>({status:"ok",kind:"number",value});
const exact=(r:Record<string,unknown>,keys:string[])=>Object.keys(r).every(k=>keys.includes(k));
const plain=(r:unknown):r is Record<string,unknown>=>!!r&&typeof r==="object"&&Object.getPrototypeOf(r)===Object.prototype;
/** Trusted host capability, never consumes caller-supplied native state or viewer identity.
 * sourceScope must come from separately established source semantics; a source script
 * cannot declare itself compatible or expose nohp/out/viewer state by request fields.
 */
export function createRoleReadQuery(api:Api,readMatch:()=>Match,viewer:Seat,sourceScope?:SourceLifeScope){
 const m=readMatch(),g=m.state;
 if(!Number.isSafeInteger(viewer)||!g.players[viewer])throw Error("unknown trusted viewer");
 api.checkState(g);const view=api.perspective(g,viewer);
 const targetOk=!!g.scenario.identity&&!g.scenario.training&&!g.scenario.contest&&!g.scenario.rulePack&&!g.draft&&g.players.every(p=>!p.concealed&&!p.partner);
 const sourceOk=sourceScope?.schema==="identity-visible-life/1"&&sourceScope.noOutOrRemoved===true&&sourceScope.noNoHp===true&&sourceScope.logicalLinkKnown===true;
 function query(input:unknown):RoleResult{
  if(readMatch().state!==g)return hold("stale-native-snapshot");
  if(!targetOk||!sourceOk)return hold("unproved-source-or-native-life-scope");
  if(!plain(input)||typeof input.op!=="string"||!Number.isSafeInteger(input.seat)||!view.players[input.seat as number])return hold("invalid-typed-role-query");
  // Unknown and arbitrary storage/skill identities never default to false or zero.
  if(["player.hasSkill","player.hasStockSkill","player.getSkills"].includes(input.op))return hold("source-skill-membership-expansion-unproved");
  if(["player.hasMark","player.countMark","player.getStorage"].includes(input.op))return hold("source-mark-storage-binding-unproved");
  if(["player.isOut","player.isRest","player.isDying","player.isTurnedOver"].includes(input.op))return hold("source-status-lifecycle-unproved");
  const p=view.players[input.seat as number];
  if(!p.general||p.concealed||!Number.isSafeInteger(p.hp)||!Number.isSafeInteger(p.maxHp))return hold("unknown-public-vitals");
  if(input.op==="player.getHp"||input.op==="player.getDamagedHp"){
   if(!exact(input,["op","seat","raw"])||input.raw!==undefined&&typeof input.raw!=="boolean")return hold("invalid-typed-role-query");
   const hp=input.raw?p.hp:Math.max(0,p.hp);
   return n(input.op==="player.getHp"?hp:p.maxHp-hp);
  }
  if(!exact(input,["op","seat"]))return hold("invalid-typed-role-query");
  switch(input.op){
   case "player.isIn":case "player.isAlive":return b(p.life!=="dead"); // native dying remains alive; no source out/removed premise
   case "player.isDead":return b(p.life==="dead");
   case "player.isDamaged":return b(p.hp<p.maxHp); // source method does not require alive
   case "player.isHealthy":return b(p.hp>=p.maxHp);
   case "player.isLinked":return b(p.linked);
   default:return hold("unsupported-role-query");
  }
 }
 return Object.freeze({revision:g.revision,query});
}
