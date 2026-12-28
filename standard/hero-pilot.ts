import { heroCatalog, catalogHero, heroLegacyId } from "../content/hero-catalog.ts";
import type { General, Scenario } from "../engine/cards.ts";
import { heroRegistry } from "../engine/hero-registry.ts";
import { sealScenario } from "../engine/ruleset/pack.ts";
import { identity } from "./identity.ts";

const qualified = heroCatalog.filter(row => row.general.versionKey !== undefined);
export const pilotKeys = qualified.map(row => row.versionKey);
export const pilotRegistry = heroRegistry(qualified.map(row => ({
  versionKey:row.versionKey, name:row.general.name, version:"经典",
})));

export function pilotGeneral(versionKey:string):General {
  const row = catalogHero(versionKey);
  if (row.general.versionKey === undefined) throw new Error("Unknown legacy identity version");
  return row.general;
}

export function pilotIdentity(count=5, versionKey="msgs-4743-classic", rulePack?:string):Scenario {
  const row = catalogHero(versionKey), general = pilotGeneral(versionKey), policy = row.identity;
  if (!policy.counts.includes(count) || rulePack !== undefined && !policy.customRules) {
    throw new Error("Unsupported identity content configuration");
  }
  const base = identity(count), config = base.identity!;
  const source = policy.rulePack ?? rulePack;
  return sealScenario({...base,id:heroLegacyId(row,count),
    identity:{...config,generals:[...config.generals,general]},
    ...(source === undefined ? {} : {rulePack:source})});
}
