import type {Game,Player,Use} from "../model.ts";
import type {Card} from "../cards.ts";
import {has} from "./loadout.ts";
import {emit} from "../zones.ts";
import {yongdiHero,yongdiVersion,zhenlueIdentity} from "./yongdi-binding.ts";
export type ZhenOrigin=Readonly<{card:number;actor:number;name:string;family:number;stamp:number;locked:boolean}>;
export type ZhenVeto=Readonly<{card:number;actor:number;subject:number;kind:"trick"|"counter";stamp:number}>;
function active(g:Game,p:Player){
 const h=p.general;
 return g.scenario.id===zhenlueIdentity&&p.life==="alive"&&h?.versionKey===yongdiVersion&&h.name===yongdiHero.name&&"revision" in h&&h.revision===yongdiHero.revision&&
 h.hp===3&&h.faction==="魏"&&h.gender==="男"&&JSON.stringify(h.skills)===JSON.stringify(yongdiHero.skills)&&has(p,"缜略");
}
export function zhenDelayBlocked(g:Game,p:Player,face:Card){
 return face.family==="延时"&&active(g,p);
}
export function zhenOriginLive(g:Game,id:number){
 return g.resolving.includes(id)||g.players.some(p=>p.delays.some(d=>d.card===id));
}
/** Actual ordinary/delayed use or counter reply after its physical paid move. */
export function zhenOrigin(g:Game,actor:number,id:number,face:Card,physical:readonly number[]){
 if(g.scenario.id!==zhenlueIdentity||face.family!=="锦囊"&&face.family!=="延时")return;
 if(physical.length!==1||physical[0]!==id||!g.resolving.includes(id))throw Error("Unsupported ZhenLue physical origin");
 const family=face.family==="锦囊"?1:2,entry:ZhenOrigin=Object.freeze({card:id,actor,name:face.name,family,stamp:g.revision,
   locked:family===1&&active(g,g.players[actor])});
 g.zhenOrigins=[...(g.zhenOrigins??[]).filter(o=>o.card!==id&&zhenOriginLive(g,o.card)),entry];
 g.zhenCreated=[...g.zhenCreated??[],entry];
}
/** Only a recorded protected ordinary trick gets bypassed. Its native use
 * provenance persists even if processing spans subsequent decisions. */
export function zhenCounterVeto(g:Game,use:Use,face:Card,kind:"trick"|"counter"){
 if(g.scenario.id!==zhenlueIdentity||use.judging||face.family!=="锦囊")return false;
 const receipt=g.zhenOrigins?.find(x=>x.card===use.card&&x.actor===use.actor&&x.name===face.name);
 if(!receipt||!receipt.locked)return false;
 const subject=use.target??use.actor;
 const event:ZhenVeto={card:use.card,actor:use.actor,subject,kind,stamp:g.revision};
 g.zhenVetoes=[...g.zhenVetoes??[],event];
 emit(g,{type:"skill",actor:use.actor,name:"缜略",origin:{versionKey:yongdiVersion,skillId:"sk-1247",sourceId:"printed",branchId:"counter"}});
 return true;
}
export function zhenlueProjection(g:Game){
 if(g.scenario.id!==zhenlueIdentity){
  if(g.zhenOrigins?.length||g.zhenCreated?.length||g.zhenVetoes?.length)throw Error("Unexpected ZhenLue state");
  return {};
 }
 const windows=[];
 const describe=(use:Use,chain:readonly Use[]|undefined)=>{
  const last=chain?.at(-1)??use;
  return {base:use.card,actor:use.actor,latest:last.card,latestActor:last.actor,subject:use.target??use.actor,judging:!!use.judging};
 };
 if(g.prompt?.kind==="counter")windows.push(describe(g.prompt.use,g.prompt.chain));
 for(let i=g.stack.length-1;i>=0;i--){const e=g.stack[i];if(e.kind==="counter")windows.push(describe(e.use,e.chain));}
 return {zhenlue:{active:(g.zhenOrigins??[]).filter(o=>zhenOriginLive(g,o.card)),created:[...g.zhenCreated??[]],vetoes:[...g.zhenVetoes??[]],windows}};
}
