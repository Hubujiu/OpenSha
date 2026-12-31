// An exchange is authorized by the original print, never by a mask,
// public subscription or an extra skill acquired since the deal.
import {probes} from "../../standard/probes.ts";
import type {General} from "../cards.ts";
import {roster,trials,seizable} from "../generated.ts";
import {freezeData} from "../skill-dsl/data.ts";
import {trainingLoadout} from "./loadout-policy.ts";

export const maskPool:readonly General[]=[...roster,...trials];
freezeData(maskPool);
const excluded:readonly string[]=trainingLoadout.masks.exclude;
export function maskOptions(id:number){
  return Number.isSafeInteger(id)?maskPool[id]?.skills.filter(skill=>!excluded.includes(skill))??[]:[];
}

function samePrint(h:General,source:General){
  return h.versionKey===undefined && h.portable===undefined &&
    source.name===h.name && source.faction===h.faction && source.gender===h.gender && source.hp===h.hp &&
    source.skills.length===h.skills.length && source.skills.every((key,i)=>key===h.skills[i]);
}

const lenders:readonly (readonly [string,readonly string[]])[]=seizable;
// Keep private snapshots so that later changes to an input array cannot
// change the authority of a paid, still pending exchange.
const prints=new Map([...maskPool,...probes].map(h=>[h.name,{...h,skills:[...h.skills]}]));
const loans=new Map<string,readonly string[]>(lenders.map(([name,keys])=>[name,[...keys]]));
const transferable=new Set(lenders.flatMap(([,keys])=>keys));
export const loanable=(key:string)=>transferable.has(key);
export function loanOptions(hero:General|undefined){
  const source=hero && prints.get(hero.name);
  if(!source || !hero || !samePrint(hero,source))return [];
  return (loans.get(hero.name)??[]).filter(key=>source.skills.includes(key));
}

export const partners:readonly General[]=Object.freeze([...roster]);
export function fromDraft(h:General|undefined){
  return !!h && partners.some(p=>samePrint(h,p));
}

export const talents:readonly string[]=trainingLoadout.talents;
