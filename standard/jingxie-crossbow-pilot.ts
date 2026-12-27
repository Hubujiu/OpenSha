import {identity} from "./identity.ts";
import {sealScenario} from "../engine/ruleset/pack.ts";
import {jingxieKey,qiaosiKey,maJunIdentity,maJunVersion,jingxieRevision} from "../engine/abilities/jingxie-overlay.ts";
// Explicit incomplete internal trial; standard identity()/pilotIdentity()
// and the default UI registry do not advertise this candidate.
export function jingxieCrossbowTrial(){
 const base=identity(5),hero={versionKey:maJunVersion,revision:jingxieRevision,name:"马钧",hp:3,gender:"男" as const,faction:"魏" as const,skills:[jingxieKey,qiaosiKey]};
 return sealScenario({...base,id:maJunIdentity,identity:{...base.identity!,generals:[...base.identity!.generals,hero]}});
}
