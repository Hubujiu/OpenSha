import type { General } from "../engine/cards.ts";
import { generals } from "./identity.ts";
import { pilotGeneral, pilotKeys } from "./hero-pilot.ts";
import { standardHeroRegistry } from "./hero-registry.ts";

/** The versions a player can choose in the five-seat product. This module
 * has no UI/runtime imports, so packaging uses the same list as the app. */
export type ProductHero = Readonly<{
  versionKey: string;
  general: General;
  extended: boolean;
}>;

export const productHeroes: readonly ProductHero[] = Object.freeze([
  ...generals.map(general => {
    const registered = standardHeroRegistry.legacy(general.name);
    if (!registered) throw new Error("Unregistered base hero: " + general.name);
    return Object.freeze({ versionKey: registered.versionKey, general, extended: false });
  }),
  ...pilotKeys.map(versionKey => Object.freeze({
    versionKey, general: pilotGeneral(versionKey), extended: true,
  })),
]);

export const productHeroCounts = Object.freeze({
  base: productHeroes.filter(h => !h.extended).length,
  extended: productHeroes.filter(h => h.extended).length,
  total: productHeroes.length,
});

const versions = new Map(productHeroes.map(hero => [hero.versionKey, hero]));
if (versions.size !== productHeroes.length) throw new Error("Duplicate playable hero version");

export function productHero(versionKey: string): ProductHero {
  const hero = versions.get(versionKey);
  if (!hero) throw new Error("Unknown playable hero version: " + versionKey);
  return hero;
}
