// SPDX-License-Identifier: GPL-3.0-only
import type { Program } from "../ruleset/language.ts";
import type { Definition } from "../ruleset/pack.ts";
import { actOn, askOwner, definePack, sequence } from "../ruleset/pack.ts";

/** Only ordinary local optional triggers after the source's phase-stat reset.
 * Noname lifetime limits, usable>1, phaseBefore, explicit usage resets,
 * forced/AI/online decisions and active-card-use counters are not this domain. */
export const oncePerTurnDomain = Object.freeze({
  schema:"opensha.noname.optional-once/1",
  limit:1,
  lifetime:"global-turn-after-phase-stat-reset",
  consume:"accepted-before-effect",
  decline:"no-consumption",
  decision:"human-explicit-owner",
} as const);
export type OnceRule = Omit<Definition,"body"|"replace">;
const ownFields=new Set(["id","title","description","point","bindTo","layer","priority","later","requireAll"]);
export function lowerOptionalOnce(domain:unknown, rule:OnceRule, accepted:Program):Definition {
  if(!domain || typeof domain!=="object" || Object.getPrototypeOf(domain)!==Object.prototype ||
      Object.keys(domain).length!==Object.keys(oncePerTurnDomain).length ||
      Object.entries(oncePerTurnDomain).some(([k,v])=>(domain as Record<string,unknown>)[k]!==v))
    throw new Error("Unproved Noname once-per-turn trigger domain");
  if(!rule || typeof rule!=="object" || Object.keys(rule).some(k=>!ownFields.has(k)) ||
      rule.point.startsWith("@") || ["主动发动","轮次开始时","回合开始时","登场","回合结束时","discard","出牌阶段结束时"].includes(rule.point))
    throw new Error("Unsupported optional once-per-turn trigger window");
  if(rule.requireAll?.some(g=>typeof g==="object" && ("marked" in g && g.marked.n===rule.id || "unmarked" in g && g.unmarked.n===rule.id)))
    throw new Error("Usage guard belongs to the compiler");
  const definition:Definition={...rule,
    requireAll:[...(rule.requireAll??[]),{unmarked:{n:rule.id}}],
    body:askOwner(sequence(actOn({mark:{n:rule.id}}),accepted),"skip")};
  // Validate the closed Program against existing native/Lean wire semantics.
  definePack([definition]);
  return definition;
}
