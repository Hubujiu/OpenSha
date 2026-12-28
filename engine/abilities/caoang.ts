import {inIdentityPool} from "../../content/identity-pool.ts";
import type { Game,Use } from "../model.ts";
import { caoAng,kangKai,caoAngProfile } from "./caoang-binding.ts";
import { distance } from "../rules.ts";
import { allowed,canGift,permissions } from "../ruleset/permissions.ts";
import { def,emit,pick } from "../zones.ts";
import { muted,has } from "./loadout.ts";
import { owned } from "./jobs.ts";

// The native per-target 成为目标后 callback owns the once-per-target window.
function owner(g:Game,seat:number){
  const p=g.players[seat],h=p?.general;
  return inIdentityPool(g.scenario,caoAng) && !!g.scenario.identity && !g.draft && g.result===null &&
    p?.life==="alive" && !p.concealed && !p.pressure && !muted(p) && p.withheld!==kangKai &&
    h?.versionKey===caoAng && h.name===caoAngProfile.name && "revision" in h && h.revision===caoAngProfile.revision && has(p,kangKai);
}
export function canKangKai(g:Game,seat:number,u:Use){
  const t=u.target;
  if(!owner(g,seat) || !g.scenario.cards[u.card] || t===null || t===u.actor || g.players[t]?.life!=="alive")return false;
  const e=def(g,u).effect;
  return e.kind==="attack" && e.aim==="other" && (t===seat || distance(g,seat,t)<=1);
}
function gifts(g:Game,seat:number,target:number){
  return g.result===null && seat!==target && g.players[seat]?.life==="alive" && g.players[target]?.life==="alive"?
    owned(g.players[seat]).filter(id=>canGift(g,seat,id)):[];
}
function canEquip(g:Game,target:number,card:number){
  const p=g.players[target],face=g.scenario.cards[card],slot=face?.effect.kind==="equipment"?face.effect.slot:undefined;
  return g.result===null && p?.life==="alive" && p.hand.includes(card) && slot!==undefined &&
    g.turn.lockedHand!==target && !p.disabled?.includes(slot) && (p.equipment[slot]==null || allowed(g,target,"@canReplace",face)) &&
    (permissions(g,target)?.("use",face,{card})??true);
}
export type CaoAngStep={kind:"caoAng";stage:"accept";owner:number;use:Use} |
  {kind:"caoAng";stage:"give";owner:number;target:number} |
  {kind:"caoAng";stage:"transfer"|"reveal"|"equip";owner:number;target:number;card:number};
export function offerKangKai(g:Game,u:Use){
  const p=g.players.find(p=>canKangKai(g,p.seat,u));if(!p)return;
  pick(g,p.seat,"慷忾",[{label:"发动慷忾",priority:2,steps:[{kind:"caoAng",stage:"accept",owner:p.seat,use:u}]},
    {label:"放弃",steps:[]}]);
}
export function caoAngStep(g:Game,s:CaoAngStep){
  const seat=s.owner;
  if(s.stage==="accept"){
    if(!canKangKai(g,seat,s.use))throw Error("Invalid KangKai target window");
    emit(g,{type:"skill",actor:seat,name:"慷忾",origin:{versionKey:caoAng,skillId:"sk-3440",sourceId:"printed",branchId:"assist"}});
    const target=s.use.target!;
    if(target!==seat)g.stack.push({kind:"caoAng",stage:"give",owner:seat,target});
    g.stack.push({kind:"draw",actor:seat,count:1});return;
  }
  const target=s.target;
  if(s.stage==="give"){
    const cards=gifts(g,seat,target);
    if(cards.length)pick(g,seat,"慷忾 · 交牌",cards.map(card=>({label:g.scenario.cards[card].name,card,target,steps:[{kind:"caoAng",stage:"transfer",owner:seat,target,card}]})));
    return;
  }
  const card=s.card;
  if(s.stage==="transfer"){
    if(!gifts(g,seat,target).includes(card))throw Error("Invalid KangKai gift");
    g.stack.push({kind:"caoAng",stage:"reveal",owner:seat,target,card},{kind:"gift",actor:seat,target,cards:[card]});return;
  }
  if(s.stage==="reveal"){
    if(!g.players[target]?.hand.includes(card))return;
    emit(g,{type:"reveal",actor:target,card});
    if(canEquip(g,target,card))pick(g,target,"慷忾 · 使用装备",[
      {label:"使用装备",card,priority:2,steps:[{kind:"caoAng",stage:"equip",owner:seat,target,card}]},
      {label:"放弃",steps:[]}]);return;
  }
  if(!canEquip(g,target,card))throw Error("Invalid KangKai equipment");
  g.stack.push({kind:"launch",use:{actor:target,target:null,card}});
}
