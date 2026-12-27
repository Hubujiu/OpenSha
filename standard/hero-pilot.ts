import type {General,Scenario} from "../engine/cards.ts";
import {pilotRoster} from "../engine/generated.ts";
import {heroRegistry} from "../engine/hero-registry.ts";
import {fleetSkills,wangJun} from "../engine/abilities/fleet-binding.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {identity} from "./identity.ts";

export const pilotRegistry=heroRegistry([
  {versionKey:wangJun.versionKey,name:"王濬",version:"经典"},
]);

// Keep the version key, native skill subscriptions and public display
// metadata in the scenario dictionary. Never infer an alias by display name.
function pilotGeneral(versionKey:string):General {
  const row=pilotRegistry.get(versionKey);
  const spec=pilotRoster.find(h=>h.name===versionKey);
  if(!row || !spec || row.legacyName || spec.skills.length!==fleetSkills.length ||
     spec.skills.some((key,i)=>key!==fleetSkills[i].key))throw new Error("Unbound identity pilot");
  return {...spec,versionKey,name:row.name};
}

export function pilotIdentity(count=5,versionKey:string=wangJun.versionKey,rulePack?:string):Scenario {
  const base=identity(count),config=base.identity!;
  const general=pilotGeneral(versionKey);
  return sealScenario({...base,id:"identity-pilot-1-"+count+"-"+versionKey,
    identity:{...config,generals:[...config.generals,general]},...(rulePack===undefined?{}:{rulePack})});
}
