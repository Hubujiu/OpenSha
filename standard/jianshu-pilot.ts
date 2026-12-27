import {identity} from "./identity.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {yongdiHero} from "../engine/abilities/yongdi-binding.ts";
import {jianshuIdentity} from "../engine/abilities/yongdi-binding.ts";
export function jianshuTrial(){
 const base=identity(5);
 return sealScenario({...base,id:jianshuIdentity,identity:{...base.identity!,generals:[...base.identity!.generals,yongdiHero]}});
}
