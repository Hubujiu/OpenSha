import type { General, Scenario } from "../cards.ts";
import { loadPack, programId, readPack, readTable, sealScenario } from "../ruleset/pack.ts";
import { compileSkillLibrary } from "./library.ts";
import type { CompiledLibrary } from "./library.ts";
import { integer, invalid, list, object, text } from "./data.ts";
import type { Fields } from "./data.ts";
import { heroSkillBindings } from "../../content/hero-skill-bindings.ts";
import { catalogHero } from "../../content/hero-catalog.ts";

export type Admission = Readonly<{
  admitted:true;library:CompiledLibrary;
  guarantees:readonly string[];
  scope:"closed-dsl-portable-table";
}>;

const admissions=new WeakSet<Admission>();

export function admitSkillLibrary(source:string):Admission {
  const library=compileSkillLibrary(source);
  for (const hero of library.heroes) {
    const known=heroSkillBindings.find(row=>row.versionKey===hero.versionKey);
    if (known) {
      if (!known.executableDslComplete || hero.skills.length!==known.skills.length ||
          hero.skills.some(skill=>!known.skills.some(row=>row.key===skill.key && row.implementation==="dsl"))) {
        invalid("canonical hero still has native or missing skills: "+hero.versionKey);
      }
      if (hero.runtimeName!==known.general.name) invalid("canonical hero name");
      const trusted=loadPack(true,catalogHero(hero.versionKey).identity.rulePack);
      for (const skill of hero.skills) {
        const binding=known.skills.find(row=>row.key===skill.key)!;
        if (skill.ruleIds.length!==binding.dslRuleIds.length ||
            skill.ruleIds.some(id=>!binding.dslRuleIds.includes(id))) invalid("canonical rule identity");
        const actual=library.pack.rules.filter(rule=>skill.ruleIds.includes(rule.id));
        const expected=trusted.rules.filter(rule=>binding.dslRuleIds.includes(rule.id));
        if (expected.length!==binding.dslRuleIds.length ||
            programId({version:1,rules:actual,labels:[]})!==programId({version:1,rules:expected,labels:[]})) {
          invalid("canonical rule semantics differ");
        }
      }
    } else {
      if (hero.versionKey.startsWith("msgs-")) invalid("unregistered canonical hero");
      const reserved=new Set(heroSkillBindings.flatMap(row=>row.skills.map(skill=>skill.key)));
      if (hero.skills.some(skill=>reserved.has(skill.key) || skill.key.startsWith("msgs-"))) invalid("reserved skill identity");
    }
    for (const skill of hero.skills) for (const id of skill.ruleIds) {
      const binding=library.pack.rules.find(rule=>rule.id===id)!.bindTo;
      if (typeof binding!=="object" || !("skill" in binding) || binding.skill.name!==skill.key) {
        invalid("portable admission requires exact skill bindings");
      }
    }
  }
  const admission:Admission=Object.freeze({admitted:true,library,scope:"closed-dsl-portable-table",guarantees:Object.freeze([
    "closed syntax and bounded expansion",
    "unique version, skill, and rule identities",
    "owner-scoped bindings and registered capabilities",
    "existing validated runtime operations",
  ])});
  admissions.add(admission);
  return admission;
}

/** Admission checks executable structure. It cannot prove that a human's
 * interpretation of a printed skill is the correct rule specification. */
export function instantiateSkillTable(admission:Admission,source:string):Scenario {
  if (!admission || !admissions.has(admission)) invalid("admission");
  const library=admission.library;
  if (typeof source!=="string" || source.length>2_000_000) invalid("table source");
  const table=object(JSON.parse(source),"cardPack cards drawCount id initialHand seats version");
  if (table.version!==1) invalid("table version");
  const seats=list(table.seats,64).map(value=>{
    const seat=object(value,"hp team versionKey"),key=text(seat.versionKey);
    const hero=library.heroes.find(row=>row.versionKey===key);
    if (!hero) invalid("unadmitted hero");
    const hp=integer(seat.hp,1,255),known=heroSkillBindings.find(row=>row.versionKey===key);
    if (known && hp!==known.general.hp) invalid("canonical hero HP");
    return {team:integer(seat.team,0,2147483647),hp,name:hero.runtimeName,
      skills:hero.skills.map(skill=>skill.key)};
  });
  const cardPack=readPack(JSON.stringify(table.cardPack));
  if (cardPack.rules.some(rule=>typeof rule.bindTo!=="object" || !("card" in rule.bindTo))) {
    invalid("card pack binding");
  }
  const pack={version:1,rules:[...library.pack.rules,...cardPack.rules],labels:[...library.pack.labels,...cardPack.labels]};
  const {cardPack:_,...layout}=table;
  const scenario=readTable(JSON.stringify({...layout,seats,pack}));
  return sealScenario({...scenario,seats:scenario.seats.map((seat,index)=>({...seat,
    general:admittedGeneral(admission,(table.seats as Fields[])[index].versionKey as string,seats[index].hp),
  }))});
}

export function admittedGeneral(admission:Admission,versionKey:string,hp:number,
    faction?:General["faction"],gender?:General["gender"]):General {
  if (!admission || !admissions.has(admission)) invalid("admission");
  const hero=admission.library.heroes.find(row=>row.versionKey===versionKey);
  if (!hero) invalid("unadmitted hero");
  const known=heroSkillBindings.find(row=>row.versionKey===versionKey);
  if (faction===undefined) faction=known?.general.faction??"群";
  if (gender===undefined) gender=known?.general.gender??"男";
  if (!["魏","蜀","吴","群"].includes(faction) || !["男","女"].includes(gender)) invalid("general profile");
  if (known && (hp!==known.general.hp || faction!==known.general.faction || gender!==known.general.gender)) {
    invalid("canonical general profile");
  }
  return Object.freeze({name:hero.runtimeName,hp:integer(hp,1,255),faction,gender,
    skills:Object.freeze([]),portable:Object.freeze(hero.skills.map(skill=>skill.key))});
}
