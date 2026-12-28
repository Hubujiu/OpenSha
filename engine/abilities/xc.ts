import type {Game} from "../model.ts";
import {emit} from "../zones.ts";
import {muted} from "./loadout.ts";

export const hero={versionKey:"msgs-2890-classic",name:"向宠",gender:"男" as const,hp:4,revision:41756,faction:"蜀" as const,skills:[]};
export type XC={owner:number,phase?:number,used?:number[],turn?:number,debt?:number,paid?:Record<number,number>,pending?:{card:number,turn:number,seq:number,revision:number}};
export type Board=Game & {xc?:XC};
function exact(g:Game,actor:number){
  const h=g.players[actor]?.general;
  return !!h && "versionKey" in h && h.versionKey===hero.versionKey && "revision" in h &&
    h.revision===hero.revision && h.name===hero.name && h.hp===4 && h.faction==="蜀" &&
    h.gender==="男" && !h.skills.length && !h.portable?.length && !g.result && !g.draft &&
    !g.scenario.contest && !!(g.scenario.identity || g.scenario.training);
}
export function bind(g:Board,actor:number){
  if(g.xc || !exact(g,actor))return false;
  g.xc={owner:actor};
  return true;
}
export function active(g:Board,actor:number){
  const p=g.players[actor];
  if(g.xc && g.xc.owner===actor && exact(g,actor) && p.life==="alive" && !p.concealed && !muted(p))return g.xc;
}
export function announce(g:Game,actor:number,id:2902|2903,branch:string){
  const origin={versionKey:hero.versionKey,skillId:"sk-"+id,sourceId:"printed",branchId:branch};
  const event={type:"skill" as const,actor,name:id===2902?"固营":"睦阵",origin};
  emit(g,event);
}
