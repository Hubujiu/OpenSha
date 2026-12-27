import {baiyiSeatRingId} from "../seat-ring.ts";
import type {Game,Player,Option} from "../model.ts";
import {has} from "./loadout.ts";
import {label,omit} from "./jobs.ts";
import {publicName} from "../rules.ts";
import {detach,emit,pick,remove} from "../zones.ts";
import {hand,gear,delay,table,trash,receive} from "../movement.ts";
import {roster} from "../generated.ts";

import {jinglueVersion,jinglueRevision,jinglueKey} from "./sima-shi-identity.ts";
export {jinglueVersion,jinglueRevision,jinglueKey} from "./sima-shi-identity.ts";
export const jinglueIdentity="identity-pilot-1-5-"+jinglueVersion;
export const jinglueSelfIdentity=jinglueIdentity+"-self-v2";
export const isJinglueTrial=(id:string)=>id===jinglueIdentity||id===jinglueSelfIdentity||id===baiyiSeatRingId;
const selfScope=(id:string)=>id===jinglueSelfIdentity||id===baiyiSeatRingId;
const skills=[jinglueKey,jinglueVersion+"/sk-2246",jinglueVersion+"/sk-2247"];
export type JinglueMark=Readonly<{owner:number;holder:number;card:number;at:number}>;
export type JinglueEffect={kind:"jinglue";actor:number}&(
 {stage:"target";target:number;at:number}|{stage:"card";target:number;card:number;at:number}|{stage:"end"});
function exact(p:Player){
 const h=p.general;
 return h?.versionKey===jinglueVersion&&h.name==="司马师"&&h.hp===4&&h.faction==="魏"&&h.gender==="男"&&
   "revision" in h&&h.revision===jinglueRevision&&JSON.stringify(h.skills)===JSON.stringify(skills);
}
function inTrial(g:Game){
 const list=g.scenario.identity?.generals;
 return isJinglueTrial(g.scenario.id)&&!g.scenario.training&&!g.scenario.contest&&g.scenario.rulePack===undefined&&g.players.length===5&&
   !!list&&list.length===roster.length+1&&list.at(-1)?.versionKey===jinglueVersion&&JSON.stringify(list.slice(0,-1))===JSON.stringify(roster);
}
function liveOwner(g:Game,p:Player|undefined){
 return !!p&&inTrial(g)&&g.result===null&&!g.draft&&p.life==="alive"&&exact(p)&&has(p,jinglueKey);
}
function choices(g:Game,p:Player){
 // Other-role-only pilot: self marking during mandatory discard requires
 // a separate proved refill budget, and is not silently enabled here.
 return liveOwner(g,p)&&g.turn.seat===p.seat&&g.turn.phase==="play"&&!g.jinglueMark&&!g.turn.flags.includes(jinglueKey)?
   g.players.filter(t=>(t!==p||selfScope(g.scenario.id))&&t.life==="alive"&&t.hand.length).map(t=>t.seat):[];
}
export function jinglueAvailable(g:Game,p:Player){return choices(g,p).length>0;}
export function openJinglue(g:Game,actor:number,name:string){
 if(name!==jinglueKey)return false;
 const p=g.players[actor],targets=choices(g,p);
 if(!targets.length)throw Error("Invalid Jinglue activation");
 pick(g,actor,"景略 · 选择角色",[...targets.map(target=>({target,label:publicName(g.players[target]),steps:[{kind:"jinglue" as const,stage:"target" as const,actor,target,at:g.revision}]})),omit]);
 return true;
}
function announce(g:Game,m:JinglueMark,branchId:string){
 if(!liveOwner(g,g.players[m.owner]))throw Error("Invalid Jinglue owner");
 emit(g,{type:"skill",actor:m.owner,name:"景略",origin:{versionKey:jinglueVersion,skillId:"sk-2245",sourceId:"printed",branchId}});
}
export function resolveJinglue(g:Game,e:JinglueEffect){
 if(e.stage==="end"){turnEnd(g,e.actor);return;}
 const p=g.players[e.actor],t=g.players[e.target];
 if(g.revision!==e.at+1||!choices(g,p).includes(e.target)||!t)throw Error("Expired Jinglue selection");
 if(e.stage==="target"){
  const opts:Option[]=t.hand.map(card=>({card,label:label(g,card),steps:[{kind:"jinglue",stage:"card",actor:p.seat,target:t.seat,card,at:g.revision}]}));
  pick(g,p.seat,"景略 · 观看手牌",[...opts,omit]);return;
 }
 if(!t.hand.includes(e.card))throw Error("Marked card not owned");
 const mark:JinglueMark={owner:p.seat,holder:t.seat,card:e.card,at:g.revision};
 g.jinglueMark=mark;g.jinglueVisited=[...new Set([...(g.jinglueVisited??[]),t.seat])];
 g.turn.flags.push(jinglueKey);announce(g,mark,"mark");
}
/** A true CARD USE (not playing a response card) consumes this physical
 * mark. Only the marked original user's own use is nullified. */
export function jinglueUse(g:Game,user:number,costs:readonly number[]){
 const m=g.jinglueMark;if(!m||!costs.includes(m.card))return false;
 delete g.jinglueMark;
 if(!liveOwner(g,g.players[m.owner])||m.holder!==user)return false;
 announce(g,m,"nullify");return true;
}
/** Moving to another owner, draw pile or off-table storage loses the mark.
 * Moving to the processing area retains it until a use/discard decision. */
export function jinglueMove(g:Game,id:number,src:number,dst:number){
 const m=g.jinglueMark;if(!m)return;
 if(!liveOwner(g,g.players[m.owner])){delete g.jinglueMark;return;}
 if(m.card!==id)return;
 if(dst===table||dst===trash||dst===hand(m.holder)||dst===gear(m.holder)||dst===delay(m.holder))return;
 delete g.jinglueMark;
}
/** Invoked only after the physical discard was recorded and entered trash. */
export function jinglueDiscard(g:Game,id:number){
 const m=g.jinglueMark;
 if(!m||m.card!==id)return;
 delete g.jinglueMark;
 const p=g.players[m.owner];if(!liveOwner(g,p)||!g.discardPile.includes(id))return;
 announce(g,m,"discard");remove(g.discardPile,id);emit(g,{type:"reveal",actor:m.owner,card:id});receive(g,p,id,trash);
}
function turnEnd(g:Game,actor:number){
 const m=g.jinglueMark;
 if(!m||m.holder!==actor||g.turn.seat!==actor)return;
 delete g.jinglueMark;
 const p=g.players[m.owner],t=g.players[actor];
 if(!liveOwner(g,p)||!t||!t.hand.includes(m.card)&&!Object.values(t.equipment).includes(m.card)&&!t.delays.some(d=>d.card===m.card))return;
 announce(g,m,"end");emit(g,{type:"reveal",actor:m.owner,card:m.card});
 if(m.owner!==m.holder||!p.hand.includes(m.card))receive(g,p,m.card,detach(g,t,m.card));
}
/** Private kernel projection only in exact isolated scenario. Old frame
 * bytes are unchanged by omitting the entire field. */
export function jinglueProjection(g:Game){
 if(!isJinglueTrial(g.scenario.id)){if(g.jinglueMark||g.jinglueVisited?.length)throw Error("Unexpected Jinglue state");return {};}
 const q=g.prompt,m=g.jinglueMark;
 const step=q?.kind==="pick"?q.options[0]?.steps[0]:undefined;
 const menu=step?.kind==="jinglue"&&step.stage!=="end"&&q?.kind==="pick"?q.options.slice(0,-1).map(o=>step.stage==="target"?o.target!:o.card!):[];
 return {jinglue:{...(selfScope(g.scenario.id)?{selfTrial:true as const}:{}),mark:m?[m.owner,m.holder,m.card,m.at]:[],visited:[...(g.jinglueVisited??[])],
   stage:step?.kind==="jinglue"&&step.stage!=="end"?step.stage:"",target:step?.kind==="jinglue"&&step.stage==="card"?step.target+1:0,menu}};
}
