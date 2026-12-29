import type { AtomicStep } from "./commands.ts";
import type { Effect, Game } from "../model.ts";
import { assertEffectShape } from "./effect-schema.ts";
import { authorizeEffect } from "./effect-contracts.ts";

// This is an internal scheduler port. Portable content must still bind
// Operation -> AtomicIntent, and cannot submit an arbitrary host job.
// A committed frame can share a Use or hit with another pending job.
// Validate again before dispatch, without copying or freezing those values.
function admit(g: Game, effect: Effect) {
  assertEffectShape(effect);
  authorizeEffect(g, effect);
}

// Only these commands also have a synchronous entry. Reuse admission
// before the first debit, event or random sample, without adding a frame.
type Immediate = Extract<AtomicStep, {kind: "draw" | "heal" | "loseHp" | "loseMaxHp" |
  "logSkill" | "flag" | "gift" | "take"}>;
export function requireImmediate<K extends Immediate["kind"]>(
  g: Game, kind: K, step: Extract<Immediate, {kind: K}>,
) {
  admit(g, step);
  if (step.kind !== kind) throw Error("Wrong immediate command");
}

function indexIn(g: Game, index: number, allowEnd: boolean) {
  if (!Number.isSafeInteger(index) || index < 0 || index >= g.stack.length + Number(allowEnd))
    throw Error("Invalid effect stack index");
}

// Batch arguments follow physical stack order. Nothing is published until
// the whole batch has passed both the structural and host-specific checks.
export function enqueueEffects(g: Game, ...steps: Effect[]) {
  for (const step of steps) admit(g, step);
  return g.stack.push(...steps);
}

export function insertEffects(g: Game, index: number, ...steps: Effect[]) {
  indexIn(g, index, true);
  for (const step of steps) admit(g, step);
  g.stack.splice(index, 0, ...steps);
}

export function replaceEffect(g: Game, index: number, step: Effect) {
  indexIn(g, index, false);
  admit(g, step);
  g.stack[index] = step;
}

export function removeEffect(g: Game, index: number) {
  indexIn(g, index, false);
  g.stack.splice(index, 1);
}

// A cancellation may only remove existing frames, preserving sibling order.
// The predicate belongs to the host. No DSL value can supply code here.
export function retainEffects(g: Game, keep: (step: Effect, index: number) => boolean) {
  g.stack = g.stack.filter(keep);
}

export function peekEffect(g: Game): Effect | undefined {
  if (!g.stack.length) return;
  const step = g.stack[g.stack.length - 1];
  admit(g, step);
  return step;
}

export function popEffect(g: Game) {
  const step = peekEffect(g);
  if (step) g.stack.pop();
  return step;
}
