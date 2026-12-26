import type { Action } from "../engine/model.ts";
import type { Perspective } from "../engine/view.ts";
import { targetsOf } from "./labels.ts";
import { def } from "../engine/zones.ts";

export type Selection = { card: number | null; variant: number; targets: number[] };
export const empty: Selection = { card: null, variant: 0, targets: [] };

export const usesCard = (a: Action, id: number | null) => id !== null && "card" in a &&
  (a.card === id || ((a.type === "play" || a.type === "respond") && !!a.materials?.includes(id)));

// Group by what a card is being used as. Target choices must still match
// an actual action from the engine, including ordered pairs for 借刀杀人.
export function selection(v: Perspective, s: Selection) {
  const groups = new Map<string, Action[]>();
  for (const a of v.actions) {
    if (!usesCard(a, s.card)) continue;
    const key = a.type === "play" || a.type === "respond"
      ? [a.type, a.as, ...a.materials ?? []].join("/") : a.type;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(a);
  }
  const variants = [...groups.values()].sort((a,b) => Number(a[0].type === "recast") - Number(b[0].type === "recast"));
  const actions = variants[s.variant] ?? [];
  const ordered = actions[0]?.type === "play" && def(v, actions[0]).effect.kind === "borrow";
  function fits(a: Action, ids: number[]) {
    const targets = targetsOf(a);
    return ids.every((id, i) => ordered ? targets[i] === id : targets.includes(id));
  }
  const confirm = actions.find(a => targetsOf(a).length === s.targets.length && fits(a,s.targets));
  const available = (id: number) => s.targets.includes(id) || actions.some(a => fits(a,[...s.targets, id])) ||
    actions.some(a => fits(a, [id]));
  function toggle(id: number): Selection {
    if (s.targets.includes(id)) return { ...s, targets: ordered ? [] : s.targets.filter(t => t !== id) };
    const next = [...s.targets, id];
    return { ...s, targets: actions.some(a => fits(a, next)) ? next : [id] };
  }
  return { variants, actions, confirm, available, toggle };
}
