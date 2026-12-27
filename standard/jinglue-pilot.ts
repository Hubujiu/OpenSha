import {identity} from "./identity.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {jinglueVersion,jinglueKey,jinglueRevision,jinglueIdentity} from "../engine/abilities/jinglue.ts";
/** Explicit incomplete five-seat trial, not default identity registration. */
export function jinglueTrial(){
 const base=identity(5),hero={versionKey:jinglueVersion,revision:jinglueRevision,name:"司马师",hp:4,gender:"男" as const,faction:"魏" as const,
   skills:[jinglueKey,jinglueVersion+"/sk-2246",jinglueVersion+"/sk-2247"]};
 return sealScenario({...base,id:jinglueIdentity,identity:{...base.identity!,generals:[...base.identity!.generals,hero]}});
}
