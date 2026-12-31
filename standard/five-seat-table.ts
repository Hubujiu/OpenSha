import { admittedKeys } from "../engine/skill-dsl/catalog.ts";
import type { CatalogAdmission } from "../engine/skill-dsl/catalog.ts";
import { admittedIdentity, heroVersion } from "./unified-identity.ts";
import { chooseBotAction } from "../engine/bot.ts";
import { newMatch, submit, trySubmit } from "../engine/match.ts";
import type { Match, Submission } from "../engine/match.ts";
import type { Action } from "../engine/model.ts";
import { perspective } from "../engine/view.ts";

export function automatic(m: Match) {
  const q = m.state.prompt;
  if (!q) return m;
  return submit(m, chooseBotAction(perspective(m.state, q.actor)));
}

// A human choice and the rest of the hidden draft publish atomically.
// On failure retain the snapshot the user was looking at before this call.
export function localDecision(m: Match, input?: Action): Submission {
  const prompt = m.state.prompt;
  if (!prompt) return {accepted:false,match:m,reason:"Match has ended"};
  try {
    const action = input === undefined ? chooseBotAction(perspective(m.state, prompt.actor)) : input;
    const decision = trySubmit(m,action);
    if (!decision.accepted) return decision;
    return {accepted:true,match:draftBots(decision.match)};
  } catch (error) {
    return {accepted:false,match:m,reason:error instanceof Error ? error.message : String(error)};
  }
}

export function draftBots(m: Match) {
  while (m.state.prompt?.kind === "draft" && m.state.prompt.actor !== 0) m = automatic(m);
  return m;
}

// A non-lord cannot see their candidates until the lord has selected.
// Read seat zero's own offer only when their draft decision is legal.
function firstOffer(m: Match) {
  const view = perspective(m.state, 0);
  const first = view.candidates[0];
  const version = first && heroVersion(first);
  const action = view.actions.find(a => a.type === "choose" && a.index === 0 && a.actor === 0);
  if (view.prompt?.kind !== "draft" || view.prompt.actor !== 0 || !version || !action)
    throw new Error("未获得合法选将候选");
  return {version, action};
}

/** A table holds one immutable catalog receipt. Reordering the draft never
 * changes the versions or programs the table is authorized to execute. */
export function fiveSeatTable(admission: CatalogAdmission) {
  const keys = admittedKeys(admission);
  const layout = admittedIdentity(admission);
  const start = (seed: number) => draftBots(newMatch(layout, seed));

  function swap(first: string, selected: string): readonly string[] {
    const i = keys.indexOf(first), j = keys.indexOf(selected);
    if (i < 0 || j < 0) throw new Error("Unknown playable hero version");
    if (i === j) return keys;
    const order = keys.slice();
    [order[i], order[j]] = [order[j], order[i]];
    return Object.freeze(order);
  }

  // The order is encoded in the scenario ID. This preserves the shuffled
  // deck, roles and number of draws for a given seed, including bot picks.
  function choose(versionKey: string, seed: number) {
    if (!keys.includes(versionKey)) throw new Error("Unknown playable hero version");
    let match = start(seed);
    let offer = firstOffer(match);
    if (offer.version !== versionKey) {
      const order = swap(offer.version, versionKey);
      match = draftBots(newMatch(admittedIdentity(admission, order), seed));
      offer = firstOffer(match);
      if (offer.version !== versionKey) throw new Error("选将顺序校验失败");
    }
    const chosen = localDecision(match, offer.action);
    if (!chosen.accepted) throw new Error(chosen.reason);
    return chosen.match;
  }

  return Object.freeze({layout, start, choose, swap});
}
