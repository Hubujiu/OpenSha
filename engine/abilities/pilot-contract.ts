import {renSkill} from "./h4b-ren.ts";
import {jinKey} from "./h109-binding.ts";
import {third,expel} from "./h3-third.ts";
import {caoSkills} from "./cao-binding.ts";
import {caiSkills} from "./cai-binding.ts";
import {simaSkills} from "./msgs-3602.ts";
import {riders} from "./h207-binding.ts";
import {guoSkills} from "./guo-binding.ts";
import type {Game,Player,Option} from "../model.ts";
import {pilotMode} from "../contest/pilot.ts";
import {skillKey} from "./skill-bundles.ts";
import {has} from "./loadout.ts";
import {emit,pick} from "../zones.ts";

function printed(versionKey:string,id:string,title:string){
  return {versionKey,id,key:skillKey(versionKey,id),title};
}
export const commandHero="msgs-3670-classic";
export const ming=printed(commandHero,"sk-3674","明伐");
export const musterSkill=printed(commandHero,"sk-3676","戎备");
export const loyalty=printed("msgs-2973-classic","sk-4835","忠勇");
export const raid=printed("msgs-12409-classic","sk-12410","奔袭");
export const commandSkills=[ming,musterSkill];
import {h4Skills} from "./h4-c26.ts";
export const nativeSkills=[renSkill,...h4Skills,
  printed("msgs-3338-classic","sk-3339","定品"),printed("msgs-3338-classic","sk-3340","法恩"),
  printed("msgs-3170-classic","sk-3173","千驹"),printed("msgs-3170-classic","sk-3174","倾袭"),
  printed("msgs-1532-classic","sk-1549","瑰藻"),printed("msgs-1532-classic","sk-1550","讥谀"),
  printed("msgs-2846-classic","sk-2847","精策"),
  printed("msgs-2828-classic","sk-2829","秉清"),
  printed("msgs-2762-classic","sk-2772","资援"),printed("msgs-2762-classic","sk-2773","巨贾"),
  printed("msgs-3986-classic","sk-3987","抚蛮"),
  printed("msgs-3004-classic","sk-3641","良助"),printed("msgs-3004-classic","sk-3642","返乡"),
  printed("msgs-3004-classic","sk-3007","枭姬"),printed("msgs-2797-classic","sk-2833","急盟"),
  printed("msgs-2797-classic","sk-2834","率言"),
  printed("msgs-2468-classic","sk-2469","翊赞"),printed("msgs-2468-classic","sk-2470","龙渊"),...commandSkills,loyalty,raid,{key:jinKey,title:"进讨"},...third.flatMap(h=>[...h.skills]),{key:expel,title:"排异"},...caoSkills,...caiSkills,...simaSkills,...guoSkills,...riders.flatMap(h=>h.skills)];
type Skill=ReturnType<typeof printed>;

export function owner(g:Game,p:Player,skill:Skill){
  return pilotMode(g,skill.versionKey) && !g.draft && p.general?.versionKey===skill.versionKey &&
    p.life==="alive" && !p.concealed && has(p,skill.key) && g.turn.seat===p.seat;
}
export function publish(g:Game,actor:number,s:Skill,branchId:string){
  if(!owner(g,g.players[actor],s))throw Error("Pilot skill owner mismatch");
  emit(g,{type:"skill",actor,name:s.title,origin:{versionKey:s.versionKey,skillId:s.id,sourceId:"printed",branchId}});
}

// Options contain immutable server-only continuations. Only the seat that
// answers gets labels. The replay stores its normal revision-stamped index.
export function ballot(g:Game,skill:Skill,actor:number,title:string,options:Option[],cancel=false){
  if(!owner(g,g.players[g.turn.seat],skill) || !options.length ||
    g.players[actor]?.life!=="alive")throw Error("Invalid private ballot");
  pick(g,actor,skill.title+" · "+title,cancel?[...options,{label:"放弃",steps:[]}]:options);
}
