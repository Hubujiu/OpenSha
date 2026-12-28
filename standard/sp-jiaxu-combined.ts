import {identity} from "./identity.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {yongdiHero,spCombinedIdentity} from "../engine/abilities/yongdi-binding.ts";
/** Development only: these are three evidenced partial skill paths, not the complete printed hero. */
export function spJiaXuCombined(){
 const base=identity(5);
 return sealScenario({...base,id:spCombinedIdentity,identity:{...base.identity!,generals:[...base.identity!.generals,yongdiHero]}});
}
