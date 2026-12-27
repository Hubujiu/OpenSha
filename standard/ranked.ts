import type {General,Scenario} from "../engine/cards.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {contest} from "./contest.ts";
import {pilotGeneral} from "./hero-pilot.ts";

// Historical eligibility is per version. These are independent local
// extensions of OpenSha pairs, never one combined season pool.
import {rankedEntries} from "../engine/contest/ranked-versions.ts";
export {rankedEntries};
const id=(r:typeof rankedEntries[number])=>"contest-pairs-pilot-1-"+r.versionKey+"-"+r.revision;
const scenarios=new Map<string,Scenario>();
const signed=new WeakMap<Scenario,General>();

export function rankedPairs(key:string):Scenario {
  const row=rankedEntries.find(r=>r.versionKey===key);
  if(!row)throw Error("No ranked eligibility for this version");
  const cached=scenarios.get(key);
  if(cached)return cached;
  const ranked=pilotGeneral(key);
  const scenario=sealScenario({...contest("pairs"),id:id(row),ranked});
  scenarios.set(key,scenario);
  signed.set(scenario,ranked);
  return scenario;
}
export function rankedById(value:unknown){
  const row=rankedEntries.find(r=>id(r)===value);
  if(row)return rankedPairs(row.versionKey);
}
export function rankedGeneral(s:Scenario){return signed.get(s)}
