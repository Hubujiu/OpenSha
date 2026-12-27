import {identity} from "./identity.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {staticSeatRingId,staticSeatRing} from "../engine/seat-ring.ts";
/** Static ring test bed only; no Baiyi ability or default selection. */
export function seatRingTrial(){
 const base=identity(5);
 return sealScenario({...base,id:staticSeatRingId,seatRing:[...staticSeatRing]});
}
