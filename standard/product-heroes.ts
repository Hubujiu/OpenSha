import type { General } from "../engine/cards.ts";
import { poolKeys, profileFor } from "../content/identity-pool.ts";

/** The versions a player can choose in the five-seat product. This module
 * has no UI/runtime imports, so packaging uses the same list as the app. */
export type ProductHero = Readonly<{
  versionKey: string;
  general: General;
}>;

export const productHeroes: readonly ProductHero[] = Object.freeze(poolKeys.map(versionKey =>
  Object.freeze({versionKey,general:profileFor(versionKey)})));

export const productHeroCounts = Object.freeze({total:productHeroes.length});

const versions = new Map(productHeroes.map(hero => [hero.versionKey, hero]));
if (versions.size !== productHeroes.length) throw new Error("Duplicate playable hero version");

export function productHero(versionKey: string): ProductHero {
  const hero = versions.get(versionKey);
  if (!hero) throw new Error("Unknown playable hero version: " + versionKey);
  return hero;
}
