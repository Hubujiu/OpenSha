import type { Caption, Pack, Rule } from "../ruleset/language.ts";
import { readPack, programId } from "../ruleset/pack.ts";
import { ruleCapabilities } from "../atomic/registry.ts";
import {expandMission} from "./missions.ts";
import {expandTemplates} from "./templates.ts";
import { libraryCompiler } from "./compiler.ts";
import { compilerLimits as limits } from "./language.ts";
import { freezeData, integer, invalid, list, object, text } from "./data.ts";

export type CompiledSkill = Readonly<{
  key:string;title:string;source:{url:string;revision:number|null};
  ruleIds:readonly number[];capabilities:readonly string[];
}>;
export type CompiledHero = Readonly<{versionKey:string;runtimeName:string;skills:readonly CompiledSkill[]}>;
export type CompiledLibrary = Readonly<{
  version:2;heroes:readonly CompiledHero[];pack:Pack;identity:string;capabilities:readonly string[];
}>;

function sourceReference(value:unknown) {
  const d=object(value,"revision url"),url=text(d.url,2048);
  if (!/^https:\/\/[^\s]+$/.test(url)) invalid("source URL");
  return {url,revision:d.revision===null?null:integer(d.revision,1,Number.MAX_SAFE_INTEGER)};
}

function matchesOwner(binding:unknown,versionKey:string,runtimeName:string,skill:string) {
  const b=object(binding),keys=Object.keys(b);
  if (keys.length!==1) invalid("skill binding");
  if (keys[0]==="skill") return object(b.skill,"name").name===skill;
  if (keys[0]==="general") {
    const name=object(b.general,"name").name;
    return name===versionKey || name===runtimeName;
  }
  return false;
}

export function compileSkillLibrary(source:string):CompiledLibrary {
  if (typeof source!=="string" || source.length>limits.sourceBytes) invalid("source size");
  const compileProgram=libraryCompiler();
  const input=object(JSON.parse(source),"heroes version");
  if (input.version!==2) invalid("schema version");
  const heroes:CompiledHero[]=[],rules:Rule[]=[],labels:Caption[]=[];
  const versions=new Set<string>(),skills=new Set<string>();
  for (const value of list(input.heroes,limits.heroes)) {
    const hero=object(value,"runtimeName skills versionKey");
    const versionKey=text(hero.versionKey),runtimeName=text(hero.runtimeName,80);
    if (!/^[a-z][a-z0-9._/-]*$/.test(versionKey) || versions.has(versionKey)) invalid("hero version key");
    versions.add(versionKey);
    const compiledSkills:CompiledSkill[]=[];
    for (const item of list(hero.skills,128)) {
      const mission=Object.hasOwn(object(item),"mission");
      const s=object(item,mission?"key mission rules source title":"key rules source title"),key=text(s.key,80),title=text(s.title,80);
      if (skills.has(key)) invalid("duplicate skill key");
      skills.add(key);
      const reference=sourceReference(s.source);
      const rows=expandTemplates(list(s.rules,limits.rules));
      if(mission)rows.push(...expandMission(key,s.mission));
      if (!rows.length) invalid("skill has no executable rules");
      const ruleIds:number[]=[],capabilities=new Set<string>();
      for (const row of rows) {
        const scoped=Object.hasOwn(object(row),"markScope");
        const r=object(row,scoped?"bindTo body id markScope order point replace requireAll":
          "bindTo body id order point replace requireAll");
        const id=integer(r.id,1,2147483647),point=text(r.point,87);
        if (!matchesOwner(r.bindTo,versionKey,runtimeName,key)) invalid("foreign skill binding");
        const body=compileProgram(r.body,{id,point,replace:r.replace as Rule["replace"]});
        const checked=readPack(JSON.stringify({version:1,rules:[{...r,body}],labels:[]})).rules[0];
        rules.push(checked);
        labels.push({id,title,description:""});
        ruleIds.push(id);
        for (const capability of ruleCapabilities(checked)) capabilities.add(capability);
        if (rules.length>limits.rules) invalid("rule budget");
      }
      compiledSkills.push({key,title,source:reference,ruleIds,capabilities:[...capabilities].sort()});
    }
    if (!compiledSkills.length) invalid("hero has no skills");
    heroes.push({versionKey,runtimeName,skills:compiledSkills});
  }
  if (!heroes.length) invalid("empty library");
  const pack=readPack(JSON.stringify({version:1,rules,labels}));
  const capabilities=[...new Set(heroes.flatMap(hero=>hero.skills.flatMap(skill=>skill.capabilities)))].sort();
  return freezeData({version:2,heroes,pack,identity:programId(pack),capabilities});
}
