import {identity} from "./identity.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {yongdiHero,zhenlueIdentity} from "../engine/abilities/yongdi-binding.ts";
export function zhenlueTrial(){
 const base=identity(5);
 return sealScenario({...base,id:zhenlueIdentity,identity:{...base.identity!,generals:[...base.identity!.generals,yongdiHero]}});
}
