import {inIdentityPool} from "../../content/identity-pool.ts";
import type {Game,Player,GameEvent} from "../model.ts";
import {has} from "./loadout.ts";
import {targetOption} from "./jobs.ts";
import {emit,pick} from "../zones.ts";
import {qianHero,zhenfuSkill} from "./h2-qian-binding.ts";
import {statusChange} from "../status.ts";
export type QianShieldStep={kind:"qianShield";actor:number;turn:number;target:number|null};
export type QianShieldReceipt={owner:number;turn:number;target:number};
export type QianLoss={owner:number;actor:number;turn:number;seq:number;card:number;kind:"discard"|"take";revision:number;index:number};
const exact=(g:Game,p:Player)=>inIdentityPool(g.scenario,qianHero.versionKey)&&!!g.scenario.identity&&p?.general?.versionKey===qianHero.versionKey;
export function qianLossEvent(g:Game,e:GameEvent){
 if(e.turn!==g.turn.number)return;
 let owner:number,kind:"discard"|"take";
 if(e.type==="discard"){owner=e.actor;kind="discard";}
 else if(e.type==="take"&&!e.obtain){owner=e.target;kind="take";}
 else return;
 const p=g.players[owner];
 if(owner!==g.turn.seat||!exact(g,p)||e.card===null)return;
 let index=g.transfers.length-1;
 for(;index>=0;index--){
  const m=g.transfers[index];
  if(m.id===e.card&&m.dst===1&&[3+4*owner,4+4*owner,5+4*owner].includes(m.src))break;
 }
 if(index<0)return;
 if(g.qianLoss?.some(x=>x.revision===g.revision&&x.index===index))return;
 g.qianLoss=[...g.qianLoss??[],{owner,actor:e.actor,turn:e.turn,seq:e.seq,card:e.card,kind,revision:g.revision,index}];
}
function shieldReady(g:Game,p:Player){
 return exact(g,p)&&p.life==="alive"&&has(p,zhenfuSkill.key)&&p.withheld!=="镇抚"&&g.result===null&&
  g.turn.seat===p.seat&&g.turn.phase==="end"&&!g.turn.skipped.includes("end")&&!!g.qianLoss?.some(x=>x.owner===p.seat&&x.turn===g.turn.number);
}
function shieldTargets(g:Game,owner:number){return g.players.filter(p=>p.life==="alive"&&p.seat!==owner).map(p=>p.seat);}
export function offerQianShield(g:Game,p:Player){
 if(!shieldReady(g,p)||g.qianAskedTurn===g.turn.number||g.qianDoneTurn===g.turn.number)return;
 const targets=shieldTargets(g,p.seat);if(!targets.length)return;
 const step=(target:number|null):QianShieldStep=>({kind:"qianShield",actor:p.seat,turn:g.turn.number,target});
 g.qianAskedTurn=g.turn.number;
 pick(g,p.seat,"镇抚 · 选择获得护甲角色",[...targets.map(i=>targetOption(g.players[i],[step(i)])),{label:"放弃",steps:[step(null)]}]);
}
export function qianShield(g:Game,e:QianShieldStep){
 const owner=g.players[e.actor];
 if(!shieldReady(g,owner)||e.turn!==g.turn.number||g.qianAskedTurn!==e.turn||g.qianDoneTurn===e.turn||
    e.target!==null&&!shieldTargets(g,e.actor).includes(e.target))throw Error("Invalid 镇抚 continuation");
 g.qianDoneTurn=e.turn;g.qianShieldReceipt={owner:e.actor,turn:e.turn,target:(e.target??-1)+1};
 if(e.target===null)return;
 const p=g.players[e.target];statusChange(g,p,"qianGrant",1);
 emit(g,{type:"skill",actor:e.actor,name:zhenfuSkill.title,origin:{versionKey:qianHero.versionKey,skillId:zhenfuSkill.id,sourceId:"printed",branchId:"shield"}});
 emit(g,{type:"shield",actor:e.target,amount:1});
}
