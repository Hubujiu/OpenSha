import { poolKeys } from "../content/identity-pool.ts";
import { chooseBotAction } from "../engine/bot.ts";
import { newMatch, submit, trySubmit } from "../engine/match.ts";
import type { Match, Submission } from "../engine/match.ts";
import type { Action } from "../engine/model.ts";
import { perspective } from "../engine/view.ts";
import { productHero } from "./product-heroes.ts";
import { heroVersion, unifiedIdentity } from "./unified-identity.ts";

export const productLayout = unifiedIdentity();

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

export function startProductTable(seed: number) {
  return draftBots(newMatch(productLayout, seed));
}

/** Preserve the roster length and shuffle positions. The version order is
 * part of the scenario id, so the swap replays without a special command. */
export function swapProductVersion(first: string, selected: string): readonly string[] {
  const i = poolKeys.indexOf(first), j = poolKeys.indexOf(selected);
  if (i < 0 || j < 0) throw new Error("Unknown playable hero version");
  if (i === j) return poolKeys;
  const keys = poolKeys.slice();
  [keys[i], keys[j]] = [keys[j], keys[i]];
  return Object.freeze(keys);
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

export function startChosenProductTable(versionKey: string, seed: number) {
  productHero(versionKey);
  let match = startProductTable(seed);
  let offer = firstOffer(match);
  if (offer.version !== versionKey) {
    const keys = swapProductVersion(offer.version, versionKey);
    match = draftBots(newMatch(unifiedIdentity(keys), seed));
    offer = firstOffer(match);
    if (offer.version !== versionKey) throw new Error("选将顺序校验失败");
  }
  const chosen = localDecision(match, offer.action);
  if (!chosen.accepted) throw new Error(chosen.reason);
  return chosen.match;
}
