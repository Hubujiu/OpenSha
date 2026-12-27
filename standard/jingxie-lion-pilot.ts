import {jingxieBaguaTrial} from "./jingxie-bagua-pilot.ts";
import {maJunLionIdentity} from "../engine/abilities/jingxie-overlay.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
/** Explicit incomplete v4 trial only, not a default selectable character. */
export function jingxieLionTrial(){return sealScenario({...jingxieBaguaTrial(),id:maJunLionIdentity});}
