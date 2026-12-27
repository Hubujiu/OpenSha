import type {Game,Player,Option} from "../model.ts";
import {has} from "./loadout.ts";
import {omit} from "./jobs.ts";
import {publicName} from "../rules.ts";
import {emit,pick} from "../zones.ts";
import {jinglueVersion,jinglueRevision,baiyiKey} from "./sima-shi-identity.ts";
import {baiyiSeatRingId,swapRing} from "../seat-ring.ts";
import {tick} from "../schedule.ts";
export {baiyiKey} from "./sima-shi-identity.ts";
export type BaiyiEffect={kind:"baiyi";actor:number;at:number;target:number}&({stage:"first"}|{stage:"second";first:number});

function owner(g:Game,p:Player){
 const h=p.general;
 return g.scenario.id===baiyiSeatRingId&&g.seatRing!==undefined&&p.life==="alive"&&g.result===null&&!g.draft&&
   h?.versionKey===jinglueVersion&&"revision" in h&&h.revision===jinglueRevision&&has(p,baiyiKey);
}
function targets(g:Game,p:Player,first?:number){
 // Primary source allows other roles including lord. This isolated trial
 // intentionally leaves the moving-lord round-counter branch unimplemented.
 if(!owner(g,p)||g.turn.seat!==p.seat||g.turn.phase!=="play"||p.hp>=p.maxHp||p.spent?.includes(baiyiKey))return [];
 return g.players.filter(t=>t!==p&&t.seat!==g.first&&t.seat!==first&&t.life==="alive").map(t=>t.seat);
}
export function baiyiAvailable(g:Game,p:Player){return targets(g,p).length>=2;}
export function openBaiyi(g:Game,actor:number,name:string){
 if(name!==baiyiKey)return false;
 const p=g.players[actor],seats=targets(g,p);
 if(seats.length<2)throw Error("Invalid Baiyi activation");
 const opts:Option[]=seats.map(target=>({target,label:publicName(g.players[target]),steps:[{kind:"baiyi",stage:"first",actor,at:g.revision,target}]}));
 pick(g,actor,"败移 · 选择第一名角色",[...opts,omit]);return true;
}
export function resolveBaiyi(g:Game,e:BaiyiEffect){
 const p=g.players[e.actor],first=e.stage==="second"?e.first:undefined;
 if(g.revision!==e.at+1||!targets(g,p,first).includes(e.target)||first!==undefined&&!targets(g,p).includes(first))
   throw Error("Expired or invalid Baiyi target");
 if(e.stage==="first"){
  const opts:Option[]=targets(g,p,e.target).map(target=>({target,label:publicName(g.players[target]),steps:[{kind:"baiyi",stage:"second",actor:p.seat,at:g.revision,target,first:e.target}]}));
  pick(g,p.seat,"败移 · 选择第二名角色",[...opts,omit]);return;
 }
 g.seatRing=Object.freeze(swapRing(g.seatRing!,e.first,e.target));
 p.spent=[...p.spent??[],baiyiKey];
 tick(g,"seatSwap",e.first*16+e.target);
 emit(g,{type:"skill",actor:p.seat,name:"败移",origin:{versionKey:jinglueVersion,skillId:"sk-2246",sourceId:"printed",branchId:"swap"}});
}
export function baiyiProjection(g:Game){
 if(g.scenario.id!==baiyiSeatRingId)return {};
 const q=g.prompt,step=q?.kind==="pick"?q.options[0]?.steps[0]:undefined;
 const picked=step?.kind==="baiyi"&&q?.kind==="pick";
 return {baiyi:{spent:g.players.some(p=>p.general?.versionKey===jinglueVersion&&p.spent?.includes(baiyiKey)),stage:picked?step.stage:"",first:picked&&step.stage==="second"?step.first+1:0,menu:picked?q.options.slice(0,-1).map(o=>o.target!):[]}};
}
