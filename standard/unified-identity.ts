import { poolDefinition, poolFromId } from "../content/identity-pool.ts";
import { catalogHero, heroCatalog, heroLegacyId } from "../content/hero-catalog.ts";
import { heroComposition, heroCompositions } from "../content/hero-compositions.ts";
import type { General, Scenario } from "../engine/cards.ts";
import { sealScenario } from "../engine/ruleset/pack.ts";
import { admittedProfile } from "../engine/skill-dsl/catalog.ts";
import type { CatalogAdmission } from "../engine/skill-dsl/catalog.ts";
import { identity } from "./identity.ts";

export function heroVersion(general:General):string | undefined {
  if (general.versionKey && heroCatalog.some(row=>row.versionKey===general.versionKey && row.general.name===general.name)) return general.versionKey;
  return heroCatalog.find(row => row.general.versionKey === general.versionKey &&
    row.general.name === general.name)?.versionKey;
}

/** The production five-seat layout and reproducible subsets use one factory. */
export function unifiedIdentity(keys?:readonly string[]):Scenario {
  return fromPool(poolDefinition(keys));
}

function fromPool({id,generals,rulePack}:ReturnType<typeof poolDefinition>):Scenario {
  const base=identity(5);
  return sealScenario({...base,id,identity:{...base.identity!,generals},
    ...(rulePack===undefined?{}:{rulePack})});
}

/** Build a game from an authentic, potentially restricted admission. The
 * serialized report is deliberately insufficient to construct a match. */
export function admittedIdentity(admission:CatalogAdmission,keys?:readonly string[]):Scenario {
  const versions=keys===undefined?admission.heroes.map(row=>row.versionKey):Array.from(keys);
  for(const key of versions)admittedProfile(admission,key);
  return unifiedIdentity(versions);
}

/** Historical layout decoder. New matches use unifiedIdentity. */
export function heroIdentity(versionKey:string, rulePack?:string, count=5):Scenario {
  const row = catalogHero(versionKey), policy = row.identity;
  if (rulePack !== undefined && !policy.customRules) throw new Error("Unsupported identity content configuration");
  const id=heroLegacyId(row,count),base = identity(count), source = policy.rulePack ?? rulePack;
  const generals = base.identity!.generals.slice();
  if (!generals.some(general => heroVersion(general) === versionKey)) generals.push(row.general);
  return sealScenario({...base,id,identity:{...base.identity!,generals},
    ...(source === undefined ? {} : {rulePack:source})});
}

/** Decode the named, pre-unification save layouts without changing their order. */
export function heroPoolIdentity(contractKey:string):Scenario {
  const contract=heroComposition(contractKey),base=identity(contract.seats);
  return sealScenario({...base,id:contract.scenarioId,
    identity:{...base.identity!,generals:contract.versions.map(key=>catalogHero(key).general)},
    ...(contract.rulePack===undefined?{}:{rulePack:contract.rulePack})});
}

const legacyScenes=new Map(heroCatalog.flatMap(row=>row.identity.counts.map(count=>
  [heroLegacyId(row,count),{versionKey:row.versionKey,count}] as const)));

export function heroScenarioById(id:string, rulePack?:string):Scenario | undefined {
  const pool=poolFromId(id);
  if(pool)return fromPool(pool);
  const contract=heroCompositions.find(entry=>entry.scenarioId===id);
  if(contract)return heroPoolIdentity(contract.key);
  const row = legacyScenes.get(id);
  return row ? heroIdentity(row.versionKey,rulePack,row.count) : undefined;
}

export const isHeroScenarioId = (id:string) => !!poolFromId(id) || legacyScenes.has(id) ||
  heroCompositions.some(row=>row.scenarioId===id);
