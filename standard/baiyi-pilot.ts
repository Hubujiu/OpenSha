import {jinglueTrial} from "./jinglue-pilot.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {baiyiSeatRingId,seating} from "../engine/seat-ring.ts";
/** Isolated wounded limited swap: other living non-lord participants only.
 * Moving-lord round semantics are explicitly unresolved. */
export function baiyiTrial(){
 const base=jinglueTrial(true);
 return sealScenario({...base,id:baiyiSeatRingId,seatRing:seating(5)});
}
