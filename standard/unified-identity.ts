import { catalogHero, heroCatalog, heroLegacyId } from "../content/hero-catalog.ts";
import { heroComposition, heroCompositions } from "../content/hero-compositions.ts";
import type { General, Scenario } from "../engine/cards.ts";
import { sealScenario } from "../engine/ruleset/pack.ts";
import { identity } from "./identity.ts";

export function heroVersion(general:General):string | undefined {
  return heroCatalog.find(row => row.general.versionKey === general.versionKey &&
    row.general.name === general.name)?.versionKey;
}

export function heroIdentity(versionKey:string, rulePack?:string, count=5):Scenario {
  const row = catalogHero(versionKey), policy = row.identity;
  if (rulePack !== undefined && !policy.customRules) throw new Error("Unsupported identity content configuration");
  const id=heroLegacyId(row,count),base = identity(count), source = policy.rulePack ?? rulePack;
  const generals = base.identity!.generals.slice();
  if (!generals.some(general => heroVersion(general) === versionKey)) generals.push(row.general);
  return sealScenario({...base,id,identity:{...base.identity!,generals},
    ...(source === undefined ? {} : {rulePack:source})});
}

/** Fixed pools require a named composition contract; this is not a wildcard
 * permission to combine native state machines. Legacy factories stay stable. */
export function heroPoolIdentity(contractKey:string):Scenario {
  const contract=heroComposition(contractKey),base=identity(contract.seats);
  return sealScenario({...base,id:contract.scenarioId,
    identity:{...base.identity!,generals:contract.versions.map(key=>catalogHero(key).general)},
    ...(contract.rulePack===undefined?{}:{rulePack:contract.rulePack})});
}

const legacyScenes=new Map(heroCatalog.flatMap(row=>row.identity.counts.map(count=>
  [heroLegacyId(row,count),{versionKey:row.versionKey,count}] as const)));

export function heroScenarioById(id:string, rulePack?:string):Scenario | undefined {
  const contract=heroCompositions.find(entry=>entry.scenarioId===id);
  if(contract)return heroPoolIdentity(contract.key);
  const row = legacyScenes.get(id);
  return row ? heroIdentity(row.versionKey,rulePack,row.count) : undefined;
}

export const isHeroScenarioId = (id:string) => legacyScenes.has(id) ||
  heroCompositions.some(row=>row.scenarioId===id);
