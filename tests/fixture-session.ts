// Additional scenarios for engine and UI tests. All use the live save codec.
import { heroScenarioById, identity, identityLayoutIndex } from "../standard/unified-identity.ts";
import { localRulePack } from "../content/selected.ts";
import { encode, newMatch, restore, restoreAsync, SAVE_VERSION } from "../engine/match.ts";
import { contest, contestById, forms } from "../standard/contest.ts";
import type { Scenario } from "../engine/cards.ts";
import type { Contest } from "../engine/contest/types.ts";

import { draftBots, fiveSeatTable } from "../standard/five-seat-table.ts";
import { installedCatalog } from "../engine/skill-dsl/catalog.ts";
export { automatic, draftBots, localDecision } from "../standard/five-seat-table.ts";

export const installedTable = fiveSeatTable(installedCatalog);

export const SAVE_KEY = "opensha.test.v" + SAVE_VERSION;
export const PRODUCT_LAYOUT_INDEX = 1;
export const groups=["身份","对决","军阵","合战","奇局","演阵"];
export const lineup: readonly Contest[] = Object.freeze<Contest[]>([
  "duel","relay","tandem","surge","pairs","reserves",
  "squads","command","banner","crossing","fort","race",
  "landlord","allies","siege","warlord","factions","court",
  "stratagem","triad","chess","melee","streak","pact",
  "auction","openFactions","mixedFactions","adaptive","chessLeader","chessWing",
]);

function testIdentity(count: number, doubleSpy = false) {
  return identity(count, doubleSpy, localRulePack);
}

export const layouts = Object.freeze([
  testIdentity(4), installedTable.layout, testIdentity(6), testIdentity(7), testIdentity(8), testIdentity(8, true),
  ...lineup.map(key => contest(key, localRulePack)),
]);

function layoutAt(index: number) {
  if (!Number.isSafeInteger(index) || index < 0 || index >= layouts.length) throw new Error("Unsupported layout");
  return layouts[index];
}

export function layoutName(index: number) {
  const game = layoutAt(index);
  return game.contest ? forms[game.contest][0] : index === 5 ? "8 人双内" : game.seats.length + " 人";
}

export const serialize = encode;
export function layoutIndex(s: Scenario) {
  if (!s?.contest) return identityLayoutIndex(s);
  const game = contestById(s.id, localRulePack);
  if (!game || game.contest !== s.contest || game.opener !== s.opener || game.seats.length !== s.seats?.length) return -1;
  return layouts.findIndex(layout => layout.contest === s.contest);
}

function testScenario(id: string) {
  return heroScenarioById(id) ?? contestById(id, localRulePack);
}

export function load(text: string) {
  return restore(testScenario, text);
}

export function loadAsync(text: string) {
  return restoreAsync(testScenario, text);
}

export function startTable(index: number, seed: number, opener = 0) {
  const game = layoutAt(index);
  if (!Number.isInteger(opener) || opener < 0 || opener > 3 || (opener && game.contest !== "auction"))
    throw new Error("Unexpected bid");
  if (index === PRODUCT_LAYOUT_INDEX) return installedTable.start(seed);
  return draftBots(newMatch(opener ? contest("auction", localRulePack, opener) : game, seed));
}
