import {jingxieLionTrial} from "./jingxie-lion-pilot.ts";
import {maJunVineIdentity} from "../engine/abilities/jingxie-overlay.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
/** Explicit incomplete v5 trial only, not a default selectable character. */
export function jingxieVineTrial(){return sealScenario({...jingxieLionTrial(),id:maJunVineIdentity});}
