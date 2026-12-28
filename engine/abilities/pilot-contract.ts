import {zhengrong,hongju,qingce} from "./guan-binding.ts";
import {xiaoguoSkill} from "./h3-yue-binding.ts";
import {shixiaSkill,zhenfuSkill} from "./h2-qian-binding.ts";
import {jieDaiRide,jieDaiAmbush} from "./h2-jie-dai-binding.ts";
import {jiebingSkill,hannanSkill} from "./h2-yang-binding.ts";
import {dingpinSkill,faenSkill} from "./h4b-chen-binding.ts";
import {guizaoSkill,jiyuSkill as sunLiuJiyuSkill} from "./h4c-sun-liu-binding.ts";
import {shenduanSkill,yonglueSkill} from "./h4b-han-binding.ts";
import {qianjuSkill,qingxiSkill} from "./h4b-cao-xiu-binding.ts";
import {jingceSkill} from "./h4a-guo-binding.ts";
import {sidiSkill} from "./h4a-cao-binding.ts";
import {junxingSkill,yuceSkill} from "./h4a-man-binding.ts";
import {sandSkill,jiyuSkill} from "./lou-binding.ts";
import {jinKey} from "./h109-binding.ts";
import {third,expel} from "./h3-third.ts";
import {caoSkills} from "./cao-binding.ts";
import {caiSkills} from "./cai-binding.ts";
import {simaSkills} from "./msgs-3602.ts";
import {riders} from "./h207-binding.ts";
import {guoSkills} from "./guo-binding.ts";
import type {Game,Player,Option} from "../model.ts";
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
import {jianxiang,shenshi} from "./kuai-binding.ts";
import {mouCaoSkills} from "./h4b-mou-cao-binding.ts";
import {renSkill} from "./h4b-ren.ts";
import {luoSkill,qingguoSkill} from "./h4b-zhen-binding.ts";
import {chunSkill} from "./h4b-chun-binding.ts";
import {haoSkill} from "./h4b-hao-binding.ts";
import {shensu,zhengzi} from "./h4b-xia-binding.ts";
export const nativeSkills=[printed("msgs-13676-classic","sk-13702","刚烈"),printed("msgs-13676-classic","sk-13704","清俭"),jianxiang,shenshi,...h4Skills,...mouCaoSkills,renSkill,
  printed("msgs-1541-classic","sk-1539","马术"),printed("msgs-1541-classic","sk-1540","潜袭"),
  printed("msgs-3345-classic","sk-3346","奔袭"),
  printed("msgs-3439-classic","sk-3440","慷忾"),
  printed("msgs-2938-classic","sk-2971","忠勇"),
  printed("msgs-2828-classic","sk-2829","秉清"),
  printed("msgs-2762-classic","sk-2772","资援"),printed("msgs-2762-classic","sk-2773","巨贾"),
  printed("msgs-3986-classic","sk-3987","抚蛮"),
  printed("msgs-3004-classic","sk-3641","良助"),printed("msgs-3004-classic","sk-3642","返乡"),
  printed("msgs-3004-classic","sk-3007","枭姬"),printed("msgs-2797-classic","sk-2833","急盟"),
  printed("msgs-2797-classic","sk-2834","率言"),
  printed("msgs-2468-classic","sk-2469","翊赞"),printed("msgs-2468-classic","sk-2470","龙渊"),...commandSkills,loyalty,raid,{key:jinKey,title:"进讨"},...third.flatMap(h=>[...h.skills]),{key:expel,title:"排异"},...caoSkills,...caiSkills,...simaSkills,...guoSkills,...riders.flatMap(h=>h.skills),luoSkill,qingguoSkill,chunSkill,haoSkill,shensu,zhengzi,jingceSkill,sidiSkill,junxingSkill,yuceSkill,qianjuSkill,qingxiSkill,sandSkill,jiyuSkill,shenduanSkill,yonglueSkill,guizaoSkill,sunLiuJiyuSkill,dingpinSkill,faenSkill,jiebingSkill,hannanSkill,shixiaSkill,zhenfuSkill,jieDaiRide,jieDaiAmbush,xiaoguoSkill,zhengrong,hongju,qingce];
type Skill=ReturnType<typeof printed>;

export function owner(g:Game,p:Player,skill:Skill){
  return !!g.scenario.identity && !g.draft && p.general?.versionKey===skill.versionKey &&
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
