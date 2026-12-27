import {jingxieVineTrial} from "./jingxie-vine-pilot.ts";
import {maJunRescueIdentity} from "../engine/abilities/jingxie-overlay.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
/** Explicit incomplete v6 trial only; not a default playable character. */
export function jingxieRescueTrial(){return sealScenario({...jingxieVineTrial(),id:maJunRescueIdentity});}
