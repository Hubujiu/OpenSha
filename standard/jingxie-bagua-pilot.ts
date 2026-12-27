import {jingxieShieldTrial} from "./jingxie-shield-pilot.ts";
import {maJunBaguaIdentity} from "../engine/abilities/jingxie-overlay.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
/** Explicit incomplete v3 trial, not a default selectable character. */
export function jingxieBaguaTrial(){return sealScenario({...jingxieShieldTrial(),id:maJunBaguaIdentity});}
