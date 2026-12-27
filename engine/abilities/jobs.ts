import type { Seat } from "../cards.ts";
import type { DamageEffect,Game,Option,Effect,Player } from "../model.ts";
import { pip } from "../cards.ts";
import { has,publicName } from "../rules.ts";
import { emit,pick } from "../zones.ts";

export type RankSkill="驱虎"|"天义"|"烈刃"|"制霸";
type SimpleName="涅槃"|"据守"|"崩坏"|"英魂"|"雷击"|"复原"|"翻面"|"乱武"|"强袭"|"奇谋"|"黄天"|"息伤";
export type TalentJob={kind:"ability";actor:Seat} & (
  {name:SimpleName} |
  {name:"节命"|"狂骨"|"强制弃牌";left:number} |
  {name:"暴虐"|"近攻"|"夺牌";target:Seat} |
  {name:"转移";card:number;target:Seat;source:Seat|null} |
  {name:"拾取";card:number} |
  {name:"驱虎"|"天义"|"烈刃";target?:Seat} |
  {name:"比点";skill:RankSkill;target:Seat;card?:number;other?:number} |
  {name:"引虎";target:Seat} |
  {name:"负伤";points:number} |
  {name:"消耗";skill:string}
);
export const omit:Option={label:"放弃",steps:[]};
export const show=(actor:Seat,name:string):Effect=>({kind:"logSkill",actor,name});
export const drawN=(actor:Seat,count:number):Effect=>({kind:"draw",actor,count});
export const discardOne=(actor:Seat,card:number):Effect=>({kind:"discard",actor,card});
export const wounds=(source:Seat|null,target:Seat,damage=1):DamageEffect=>({kind:"damage",source,target,damage,nature:"normal",spread:false});
export const loseOne=(target:Seat):Effect=>({kind:"loseHp",target,amount:1});
export const healOne=(actor:Seat):Effect=>({kind:"heal",actor,amount:1});
export const flag=(name:string):Effect=>({kind:"flag",name});
export const mark=(actor:Seat,skill:string):Effect=>({kind:"ability",actor,name:"消耗",skill});
export const job=(actor:Seat,name:SimpleName):TalentJob=>
  ({kind:"ability",actor,name});
export const others=(g:Game,p:Player)=>g.players.filter(t=>t!==p && t.life==="alive");
export const owned=(p:Player)=>[...p.hand,...Object.values(p.equipment)];
export const label=(g:Game,id:number)=>pip(g.scenario.cards[id])+" "+g.scenario.cards[id].name;
export const offer=(g:Game,actor:Seat,name:string,steps:Effect[],priority=1)=>
  pick(g,actor,name,[{label:"发动",priority,steps:[show(actor,name),...steps]},omit]);
export function announce(g:Game,actor:Seat,name:string) {
  emit(g,{type:"skill",actor,name});
}
export function targetOption(p:Player,steps:Effect[],priority=1,label=publicName(p)):Option {
  return {label,target:p.seat,priority,steps};
}
export function each(g:Game,skill:string,add:(p:Player)=>void) {
  for(let i=g.players.length-1;i>=0;i--) {
    const p=g.players[(g.turn.seat+i)%g.players.length];
    if(p.life==="alive" && has(p,skill))add(p);
  }
}
