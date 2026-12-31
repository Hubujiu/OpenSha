import {linkedSkills} from "./compiled/skill-bindings.ts";
import { heroCatalog } from "./hero-catalog.ts";
import type { General } from "../engine/cards.ts";

export type SkillBinding = Readonly<{
  key:string;
  source:Readonly<{url:string;revision:number|null;scope:"general-page"}>;
  implementation:"dsl"|"hybrid"|"native";
  dslSourceSchema:1|2|3|null;
  dslRuleIds:readonly number[];
  dslRuleSchemas:readonly (1|2|3)[];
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

const declarative=new Map<string,{schema:1|2|3;rules:readonly number[];formats?:readonly (1|2|3)[]}>(linkedSkills);
const partial = new Map<string,{rules:readonly number[];modules:readonly string[];requires:readonly string[]}>([]);

export const heroSkillBindings:readonly HeroSkillBinding[]=Object.freeze(heroCatalog.map(row=>{
  const skills=row.general.skills.map((key):SkillBinding=>{
    const qualified=key.includes("/sk-")?key:row.versionKey+"/"+key;
    const full=declarative.get(qualified),part=partial.get(qualified);
    const ids=full?.rules??part?.rules??[];
    const formats=full?.formats??ids.map(()=>full?.schema??2);
    if(formats.length!==ids.length)throw Error("Missing rule format "+qualified);
    const page=row.versionKey.match(/^msgs-(\d+)-/)![1];
    const revision=row.general.revision??null;
    const url="https://wiki.biligame.com/msgs/index.php?curid="+page+(revision===null?"":"&oldid="+revision);
    return Object.freeze({key,source:Object.freeze({url,revision,scope:"general-page" as const}),
      implementation:full?"dsl":part?"hybrid":"native",
      dslSourceSchema:full?.schema??(part?2:null),
      dslRuleIds:Object.freeze([...ids]),dslRuleSchemas:Object.freeze([...formats]),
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
