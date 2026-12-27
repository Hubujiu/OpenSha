import {identity} from "./identity.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {yongdiHero,yongdiIdentity} from "../engine/abilities/yongdi-binding.ts";
export function yongdiTrial(){
 const base=identity(5);
 return sealScenario({...base,id:yongdiIdentity,identity:{...base.identity!,generals:[...base.identity!.generals,yongdiHero]}});
}
