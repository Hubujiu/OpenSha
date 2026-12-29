import { pilotVersion } from "../content/hero-pilot.ts";
import { heroCatalog, catalogHero } from "../content/hero-catalog.ts";
import type { General, Scenario } from "../engine/cards.ts";
import { heroRegistry } from "../engine/hero-registry.ts";
import { heroIdentity } from "./unified-identity.ts";

const qualified = heroCatalog.filter(row => row.general.versionKey !== undefined && row.identity.counts.length > 0);
export const pilotKeys = Object.freeze(qualified.map(row => row.versionKey));
export const pilotRegistry = heroRegistry(qualified.map(row => ({
  versionKey:row.versionKey, name:row.general.name, version:"经典",
})));

export function pilotGeneral(versionKey:string):General {
  const row = catalogHero(versionKey);
  if (row.general.versionKey === undefined || !row.identity.counts.length) throw new Error("Unknown legacy identity version");
  return row.general;
}

export function pilotIdentity(count=5, versionKey:string=pilotVersion, rulePack?:string):Scenario {
  pilotGeneral(versionKey);
  return heroIdentity(versionKey,rulePack,count);
}
