import { heroRegistry } from "../engine/hero-registry.ts";
import { heroCatalog } from "../content/hero-catalog.ts";

export const standardHeroRegistry = heroRegistry(heroCatalog
  .filter(row => row.general.versionKey === undefined)
  .map(row => ({versionKey:row.versionKey,name:row.general.name,version:"经典",legacyName:row.general.name})));
