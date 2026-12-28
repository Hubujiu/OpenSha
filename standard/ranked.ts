import {renHero,renSkill} from "../engine/abilities/h4b-ren.ts";
import {chenHero,dingpinSkill,faenSkill} from "../engine/abilities/h4b-chen-binding.ts";
import {caoXiuHero,qianjuSkill,qingxiSkill} from "../engine/abilities/h4b-cao-xiu-binding.ts";
import {pair1532} from "../engine/abilities/msgs-1532.ts";
import {guo2846} from "../engine/abilities/msgs-2846.ts";
import type {Scenario} from "../engine/cards.ts";
import {issueRanked,rankedId as id} from "../engine/contest/pilot.ts";
import {contest} from "./contest.ts";
import {pilotGeneral} from "./hero-pilot.ts";

// Historical eligibility is per version. These are independent local
// extensions of OpenSha pairs, never one combined season pool.
import {rankedEntries} from "../engine/contest/ranked-versions.ts";
export {rankedEntries};
const scenarios=new Map<string,Scenario>();

export function rankedPairs(key:string):Scenario {
  const row=rankedEntries.find(r=>r.versionKey===key);
  if(!row)throw Error("No ranked eligibility for this version");
  const cached=scenarios.get(key);
  if(cached)return cached;
  const ranked=key===renHero.versionKey?{...renHero,skills:[renSkill.key]}:key===chenHero.versionKey?{...chenHero,skills:[dingpinSkill.key,faenSkill.key]}:key===caoXiuHero.versionKey?{...caoXiuHero,skills:[qianjuSkill.key,qingxiSkill.key]}:key===pair1532.versionKey?pair1532:key===guo2846.versionKey?guo2846:pilotGeneral(key);
  const scenario=issueRanked(contest("pairs"),ranked);
  scenarios.set(key,scenario);
  return scenario;
}
export function rankedById(value:unknown){
  const row=rankedEntries.find(r=>id(r)===value);
  if(row)return rankedPairs(row.versionKey);
}
