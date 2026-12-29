import { draftBots, productLayout, startProductTable } from "../standard/product-table.ts";
import { heroScenarioById, identity, identityLayoutIndex } from "../standard/unified-identity.ts";
import { localRulePack } from "../content/selected.ts";
import { encode, newMatch, restore, restoreAsync } from "../engine/match.ts";
import { contest, contestById, forms } from "../standard/contest.ts";
import type { Scenario } from "../engine/cards.ts";
import type { Contest } from "../engine/contest/types.ts";

export { automatic, draftBots, localDecision, startChosenProductTable, startProductTable } from "../standard/product-table.ts";

export const SAVE_KEY = "opensha.identity.v1";
export const PRODUCT_LAYOUT_INDEX = 1;
export const groups=["身份","对决","军阵","合战","奇局","演阵"];
export const lineup: readonly Contest[] = Object.freeze<Contest[]>([
  "duel","relay","tandem","surge","pairs","reserves",
  "squads","command","banner","crossing","fort","race",
  "landlord","allies","siege","warlord","factions","court",
  "stratagem","triad","chess","melee","streak","pact",
  "auction","openFactions","mixedFactions","adaptive","chessLeader","chessWing",
]);

function legacyIdentity(count: number, doubleSpy = false) {
  return identity(count, doubleSpy, localRulePack);
}

export const layouts = Object.freeze([
  legacyIdentity(4), productLayout, legacyIdentity(6), legacyIdentity(7), legacyIdentity(8), legacyIdentity(8, true),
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

function saveLayout(text: string) {
  if (typeof text !== "string") throw new Error("Unknown save format");
  if (text.length > 12_000_000) throw new Error("Save too large");
  const scenario = JSON.parse(text)?.scenario;
  if (typeof scenario !== "string") throw new Error("Unknown save format");
  const layout = heroScenarioById(scenario) ?? contestById(scenario, localRulePack);
  if (!layout) throw new Error("Unknown save format");
  return layout;
}

export function load(text: string) {
  return restore(saveLayout(text), text);
}

export async function loadAsync(text: string) {
  return restoreAsync(saveLayout(text), text);
}

// Serialize writes even on hosts with asynchronous storage. If a fast bot
// reached several newer decisions in the meantime, persist only the latest.
export function saveQueue(write: (text: string | null) => Promise<unknown>, report: (notice: string) => void) {
  let queued: string | null | undefined;
  let busy = false;
  return async (text: string | null) => {
    queued = text;
    if (busy) return;
    busy = true;
    try {
      while (queued !== undefined) {
        const next = queued;
        queued = undefined;
        try {
          await write(next);
          report("");
        } catch {
          report(next == null ? "未能清除已结束的存档。" : "本机存档失败，退出应用会丢失进度。");
        }
      }
    } finally {
      busy = false;
    }
  };
}

export function startTable(index: number, seed: number, opener = 0) {
  const game = layoutAt(index);
  if (!Number.isInteger(opener) || opener < 0 || opener > 3 || (opener && game.contest !== "auction"))
    throw new Error("Unexpected bid");
  if (index === PRODUCT_LAYOUT_INDEX) return startProductTable(seed);
  return draftBots(newMatch(opener ? contest("auction", localRulePack, opener) : game, seed));
}
