// A card ID indexes the immutable physical catalog in both current and
// historical matches. Only the active IDs participate in the shuffle.
import type { Scenario } from "./cards.ts";
import { catalog, standardExtraExcluded } from "./generated.ts";

const all = Object.freeze(catalog.map((_, i) => i));
const none: readonly number[] = Object.freeze([]);
const excluded: readonly number[] = Object.freeze([...standardExtraExcluded]);
const standardExtra = Object.freeze(all.filter(id => !excluded.includes(id)));

export const outsideDeck = (reviewed?: boolean) => reviewed ? excluded : none;
export const identityDeck = (reviewed?: boolean) => reviewed ? standardExtra : all;

export function openingDeck(scenario: Scenario) {
  return scenario.identity?.reviewed ? [...standardExtra] : scenario.cards.map((_, i) => i);
}
