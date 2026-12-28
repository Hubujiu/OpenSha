import {maPack,wuPack} from "../cards.ts";
import {wuBan} from "../abilities/h109-binding.ts";
import {ma} from "../abilities/h207-binding.ts";
import type {Game} from "../model.ts";

// The table is sealed and authenticated at opening. Membership in the
// standard pairs pool alone never grants an identity pilot's skills.
export function pilotMode(g:Game,key:string){
  return !!g.scenario.identity || (g.scenario.contest==="pairs" && g.scenario.ranked?.versionKey===key);
}

import type {Scenario,General} from "../cards.ts";
import {pilotRoster} from "../generated.ts";
import {sealScenario} from "../ruleset/pack.ts";
import {rankedEntries} from "./ranked-versions.ts";

const signed=new WeakMap<Scenario,General>();
export const rankedId=(r:typeof rankedEntries[number])=>"contest-pairs-pilot-1-"+r.versionKey+"-"+r.revision;
export function rankedGeneral(s:Scenario){return signed.get(s)}

// Keep authentication below the standard scenario factories. Importing
// those factories in cards.ts would initialise abilities during card setup.
export function issueRanked(base:Scenario,ranked:General){
  const row=rankedEntries.find(r=>r.versionKey===ranked.versionKey);
  const spec=pilotRoster.find(h=>h.name===ranked.versionKey);
  if(!row || !spec || base.contest!=="pairs" || base.id!=="contest-1-pairs" ||
     base.rulePack!==undefined || base.identity || base.training || ranked.portable ||
     ranked.versionKey==="msgs-1990-classic" && (ranked.name!=="曹仁" || !("revision" in ranked) || ranked.revision!==34822) ||
     ranked.versionKey==="msgs-3004-classic" && (ranked.name!=="SP孙尚香" || !("revision" in ranked) || ranked.revision!==41422) ||
     ranked.versionKey==="msgs-3338-classic" && (ranked.name!=="陈群" || !("revision" in ranked) || ranked.revision!==33890) ||
     ranked.versionKey==="msgs-3170-classic" && (ranked.name!=="曹休" || !("revision" in ranked) || ranked.revision!==27145) ||
     ranked.versionKey==="msgs-1532-classic" && (ranked.name!=="孙资刘放" || !("revision" in ranked) || ranked.revision!==41621) ||
     ranked.versionKey==="msgs-2846-classic" && (ranked.name!=="郭淮" || !("revision" in ranked) || ranked.revision!==33756) ||
     ranked.hp!==spec.hp || ranked.faction!==spec.faction || ranked.gender!==spec.gender ||
     ranked.skills.length!==spec.skills.length || ranked.skills.some((k,i)=>k!==spec.skills[i]))
    throw Error("Invalid ranked binding");
  const scenario=sealScenario({...base,id:rankedId(row),ranked,...(ranked.versionKey===ma?{rulePack:maPack()}:ranked.versionKey===wuBan?{rulePack:wuPack()}:{})});
  signed.set(scenario,ranked);
  return scenario;
}
