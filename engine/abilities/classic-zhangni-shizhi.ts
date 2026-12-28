import type {Game,Player} from "../model.ts";
import {has} from "./loadout.ts";
import {emit} from "../zones.ts";
export const classicZhangHero={versionKey:"msgs-3369-classic",name:"张嶷",hp:4,gender:"男",faction:"蜀",revision:41648} as const;
export const classicShizhiKey=classicZhangHero.versionKey+"/sk-3371";
export const classicWurongKey=classicZhangHero.versionKey+"/sk-3370";
export const classicWurongScope="identity-classic-zhangni-wurong-preflight-5";
export const classicShizhiScope="identity-classic-zhangni-shizhi-preflight-5";
export const classicShizhiRow={name:classicZhangHero.versionKey,hp:4,gender:"男",faction:"蜀",skills:[classicShizhiKey]} as const;
export const classicWurongRow={...classicShizhiRow,skills:[classicWurongKey,classicShizhiKey]} as const;
export function classicShizhiActive(g:Game,p:Player){
 return [classicShizhiScope,classicWurongScope].includes(g.scenario.id)&&!!g.scenario.identity&&p.general?.versionKey===classicZhangHero.versionKey&&p.life==="alive"&&p.hp===1&&has(p,classicShizhiKey);
}
export function recordClassicShizhi(g:Game,p:Player,id:number,as?:string,materials?:readonly number[]){
 if(classicShizhiActive(g,p)&&!materials&&g.scenario.cards[id]?.name==="闪"&&as==="杀")
  emit(g,{type:"skill",actor:p.seat,name:"矢志",origin:{versionKey:classicZhangHero.versionKey,skillId:"sk-3371",sourceId:"printed",branchId:"base"}});
}
