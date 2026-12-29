// Finite sources for changing a loadout in training and contest modes.
// A paid loan keeps its initial authority through intervening loss triggers.
// In particular a current mask or a public caption cannot seed another loan.
import type {General} from "../cards.ts";
import {roster,trials,seizable} from "../generated.ts";

export const maskPool:readonly General[]=[...roster,...trials];
const excluded=["激将","护驾","救援"];
export function maskOptions(id:number){
  return maskPool[id]?.skills.filter(skill=>!excluded.includes(skill))??[];
}

const lenders:readonly (readonly [string,readonly string[]])[]=seizable;
const loans=new Map<string,readonly string[]>(lenders);
export function loanOptions(hero:General|undefined){
  return hero&&!hero.versionKey?(loans.get(hero.name)??[]).filter(skill=>hero.skills.includes(skill)):[];
}

export const partners:readonly General[]=roster;
export function fromDraft(h:General|undefined){
  return !!h&&!h.versionKey&&partners.some(p=>p.name===h.name&&p.faction===h.faction&&
    p.gender===h.gender&&p.hp===h.hp&&p.skills.length===h.skills.length&&
    p.skills.every((key,i)=>key===h.skills[i]));
}

export const talents:readonly string[]=["武圣","咆哮","龙胆","倾国","无双","奇才","空城","谦逊","刚烈","天妒","奸雄","制衡","反间","急救"];
