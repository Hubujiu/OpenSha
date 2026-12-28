import { heroCatalog } from "./hero-catalog.ts";
import { wuSkillCoverage } from "./wu-skill-library.ts";
import type { General } from "../engine/cards.ts";

export type SkillBinding = Readonly<{
  key:string;
  source:Readonly<{url:string;revision:number|null;scope:"general-page"}>;
  implementation:"dsl"|"hybrid"|"native";
  dslSourceSchema:1|2|null;
  dslRuleIds:readonly number[];
  nativeModules:readonly string[];
  nativeModuleCoverage:"not-required"|"partial"|"unresolved";
  requirements:readonly string[];
}>;
export type HeroSkillBinding = Readonly<{
  versionKey:string;
  general:General;
  skills:readonly SkillBinding[];
  executableDslComplete:boolean;
}>;

const declarative = new Map<string,{schema:1|2;rules:readonly number[]}>([
  ["msgs-351-classic/咆哮",{schema:2,rules:[9]}],
  ["msgs-2086-classic/闭月",{schema:2,rules:[1]}],
  ["msgs-367-classic/集智",{schema:2,rules:[2]}],
  ["msgs-561-classic/连营",{schema:2,rules:[3]}],
  ["msgs-1602-classic/枭姬",{schema:2,rules:[4]}],
  ["msgs-1416-classic/英姿",{schema:2,rules:[6,7]}],
  ["msgs-363-classic/马术",{schema:2,rules:[8]}],
  ["msgs-3521-classic/sk-3522",{schema:1,rules:[23522]}],
  ["msgs-1541-classic/sk-1539",{schema:1,rules:[31539]}],
  ["msgs-2200-classic/sk-2201",{schema:1,rules:[22201]}],
]);
const partial = new Map<string,{rules:readonly number[];modules:readonly string[];requires:readonly string[]}>([
  ["msgs-13406-classic/sk-13408",{rules:wuSkillCoverage.dslRuleIds,
    modules:wuSkillCoverage.nativeModules,requires:wuSkillCoverage.missingCapabilities}],
]);

export const heroSkillBindings:readonly HeroSkillBinding[]=Object.freeze(heroCatalog.map(row=>{
  const skills=row.general.skills.map((key):SkillBinding=>{
    const qualified=key.includes("/sk-")?key:row.versionKey+"/"+key;
    const full=declarative.get(qualified),part=partial.get(qualified);
    const page=row.versionKey.match(/^msgs-(\d+)-/)![1];
    const revision=row.general.revision??null;
    const url="https://wiki.biligame.com/msgs/index.php?curid="+page+(revision===null?"":"&oldid="+revision);
    return Object.freeze({key,source:Object.freeze({url,revision,scope:"general-page" as const}),
      implementation:full?"dsl":part?"hybrid":"native",
      dslSourceSchema:full?.schema??(part?2:null),
      dslRuleIds:Object.freeze([...(full?.rules??part?.rules??[])]),
      nativeModules:Object.freeze([...(part?.modules??[])]),
      nativeModuleCoverage:full?"not-required":part?"partial":"unresolved",
      requirements:Object.freeze(full?[]:part?[...part.requires]:["native skill lowering"]),
    });
  });
  return Object.freeze({versionKey:row.versionKey,general:row.general,skills:Object.freeze(skills),
    executableDslComplete:skills.every(skill=>skill.implementation==="dsl")});
}));

export const heroSkillBindingCounts=Object.freeze({
  versions:heroSkillBindings.length,
  initialSkills:heroSkillBindings.reduce((sum,row)=>sum+row.skills.length,0),
  dsl:heroSkillBindings.flatMap(row=>row.skills).filter(skill=>skill.implementation==="dsl").length,
  hybrid:heroSkillBindings.flatMap(row=>row.skills).filter(skill=>skill.implementation==="hybrid").length,
  native:heroSkillBindings.flatMap(row=>row.skills).filter(skill=>skill.implementation==="native").length,
  completeDslHeroes:heroSkillBindings.filter(row=>row.executableDslComplete).length,
});
