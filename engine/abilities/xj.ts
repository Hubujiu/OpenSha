import type {Game} from "../model.ts";
import {emit} from "../zones.ts";
import {muted} from "./loadout.ts";

import {hero} from "./xj-binding.ts";
export {hero} from "./xj-binding.ts";
export type XJ={owner:number,gained?:number,previous?:number[],offered?:number,marks?:number[][],
  bm?:{stage:"reveal"|"draw"|"use",seq:number,turn:number,count:number,seats:number[],hand:number[]},
  ejian?:{seq:number,revision:number,targets:number[],card:number},ejianDone?:number};
export type Board=Game & {xj?:XJ};
function exact(g:Game,actor:number){
  const h=g.players[actor]?.general;
  return !!h && "versionKey" in h && h.versionKey===hero.versionKey && "revision" in h &&
    h.revision===hero.revision && h.name===hero.name && h.hp===3 && h.faction==="蜀" &&
    h.gender==="男" && h.skills.length===2 && h.skills.every((v,i)=>v===hero.skills[i]) && !h.portable?.length && !g.result && !g.draft &&
    !g.scenario.contest && !!(g.scenario.training || (g.scenario.identity && g.players.length===5 && g.scenario.id==="identity-pilot-1-5-"+hero.versionKey));
}
export function bind(g:Board,actor:number){
  if(g.xj || !exact(g,actor))return false;
  g.xj={owner:actor};
  return true;
}
export function active(g:Board,actor:number){
  const p=g.players[actor];
  if(g.xj && g.xj.owner===actor && exact(g,actor) && p.life==="alive" && !p.concealed && !muted(p))return g.xj;
}
export function announce(g:Game,actor:number,id:2689|2690,branch:string){
  const origin={versionKey:hero.versionKey,skillId:"sk-"+id,sourceId:"printed" as const,branchId:branch};
  const event={type:"skill" as const,actor,name:id===2689?"博名":"恶荐",origin};
  emit(g,event);
}
