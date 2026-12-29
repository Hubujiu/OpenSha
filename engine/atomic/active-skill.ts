import type {Game,Player,Option} from "../model.ts";
import {has} from "../abilities/loadout.ts";
import {emit,pick} from "../zones.ts";

type Skill=Readonly<{versionKey:string;key:string;id:string;title:string}>;

export function owner(g:Game,p:Player,skill:Skill){
  return !!g.scenario.identity && !g.draft && p.general?.versionKey===skill.versionKey &&
    p.life==="alive" && !p.concealed && has(p,skill.key) && g.turn.seat===p.seat;
}
export function publish(g:Game,actor:number,s:Skill,branchId:string){
  if(!owner(g,g.players[actor],s))throw Error("Active skill owner mismatch");
  emit(g,{type:"skill",actor,name:s.title,origin:{versionKey:s.versionKey,skillId:s.id,sourceId:"printed",branchId}});
}

// Options contain immutable server-only continuations. Only the seat that
// answers gets labels. The replay stores its normal revision-stamped index.
export function ballot(g:Game,skill:Skill,actor:number,title:string,options:Option[],cancel=false){
  if(!owner(g,g.players[g.turn.seat],skill) || !options.length ||
    g.players[actor]?.life!=="alive")throw Error("Invalid private ballot");
  pick(g,actor,skill.title+" · "+title,cancel?[...options,{label:"放弃",steps:[]}]:options);
}
