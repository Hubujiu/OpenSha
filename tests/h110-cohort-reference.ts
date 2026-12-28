import {zhouClassicProfile} from "./zhou-classic-reference.ts";
import {caoAngProfile} from "./caoang-reference.ts";
import {riding} from "../engine/abilities/msgs-2200.ts";
export const maDai="msgs-1541-classic",wuYi="msgs-3345-classic";
export const benxiFlag=wuYi+"/sk-3346/use";
export const cohort=[
  {versionKey:maDai,name:"马岱",version:"经典",revision:35819,skills:[maDai+"/sk-1539",maDai+"/sk-1540"]},
  {versionKey:wuYi,name:"吴懿",version:"经典",revision:41572,skills:[wuYi+"/sk-3346"]},
  caoAngProfile,
  zhouClassicProfile,
] as const;
export const cohortRiding={...riding,id:31539,bindTo:{skill:{name:cohort[0].skills[0]}},requireAll:[...riding.requireAll]};
