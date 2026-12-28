// Independent pre-migration behavior retained only as a test oracle.
import type {Effect,Game,Option,Player} from "../engine/model.ts";
import {pip} from "../engine/cards.ts";
import {pick} from "../engine/zones.ts";
import {has} from "../engine/abilities/loadout.ts";

export const yueKey="msgs-2224-classic";
export const xiaoKey="msgs-2224-classic/sk-2227";
export function classicYue(p:Player){
  return !!p.general && "versionKey" in p.general && p.general.versionKey===yueKey;
}
export function canPress(g:Game,p:Player,target:number){
  return !!g.scenario.identity && !g.draft && g.result===null && g.turn.phase==="end" &&
    g.turn.seat===target && target!==p.seat && g.players[target]?.life==="alive" &&
    p.life==="alive" && classicYue(p) && has(p,xiaoKey);
}
export function queueYue(g:Game){
  const target=g.turn.seat;
  const p=g.players.find(classicYue);
  if(p && canPress(g,p,target))g.stack.push({kind:"trait",actor:p.seat,target,name:"骁果"});
}
function label(g:Game,id:number){
  const c=g.scenario.cards[id];
  return pip(c)+" "+c.name;
}
export function press(g:Game,p:Player,target:number){
  if(!canPress(g,p,target))return;
  const actor=p.seat;
  const options:Option[]=p.hand.filter(id=>g.scenario.cards[id].family==="基本").map(card=>({
    label:label(g,card),card,priority:1,steps:[
      {kind:"discard",actor,card},
      {kind:"trait",actor:target,target:actor,name:"应战"}
    ]}));
  if(options.length)pick(g,actor,"骁果",[...options,{label:"放弃",steps:[]}]);
}
function notice(actor:number,branchId:"equip"|"damage"){
  return {kind:"logSkill",actor,name:"骁果",
    origin:{versionKey:yueKey,sourceId:"printed",skillId:"sk-2227",branchId}} as const;
}
// The victim decides after payment. A committed outcome has one public
// origin, even when there is no equipment and no second prompt.
export function answerYue(g:Game,p:Player,source:number){
  const actor=p.seat;
  if(!canPress(g,g.players[source],actor))return;
  const cards=[...p.hand.filter(id=>g.scenario.cards[id].family==="装备"),...Object.values(p.equipment)];
  const hurt:Effect[]=[notice(source,"damage"),{kind:"damage",source,target:actor,damage:1,nature:"normal",spread:false}];
  if(!cards.length){g.stack.push(...hurt.reverse());return}
  const options:Option[]=cards.map(card=>({
    label:label(g,card),card,priority:1,steps:[{kind:"discard",actor,card},
      notice(source,"equip"),{kind:"draw",actor:source,count:1}]
  }));
  pick(g,actor,"骁果 · 弃置一张装备牌",[...options,{label:"承受一点伤害",steps:hurt}]);
}
