import {jingxieCrossbowTrial} from "./jingxie-crossbow-pilot.ts";
import {maJunShieldIdentity} from "../engine/abilities/jingxie-overlay.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
/** Explicit incomplete v2 trial, not a default roster/pilot factory. The
 * original v1 remains selectable only through its own factory and save ID. */
export function jingxieShieldTrial(){return sealScenario({...jingxieCrossbowTrial(),id:maJunShieldIdentity});}
