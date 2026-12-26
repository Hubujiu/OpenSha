import type { Role } from "./cards.ts";
import type { Action, Player, Prompt } from "./model.ts";
import { rule } from "./vm.ts";

// Stable ids shared with formal/OpenSha/Identity.lean and Checks.lean.
export const roleCode: Record<Role, number> = { 主公:0, 忠臣:1, 反贼:2, 内奸:3 };
export const lifeCode: Record<Player["life"],number> = { alive:0, dying:1, dead:2 };
export const results = [null, "主忠", "反贼", "内奸"] as const;
export const promptCode: Record<Prompt["kind"],number> = {
  draft:1, pick:2, play:3, discard:4, duel:5, borrow:5, evade:5, assist:5, rescue:5, counter:5,
};
export const actionCode: Record<Action["type"],number> = {
  choose:0, activate:1, play:2, recast:3, end:4, discard:5, respond:6, pass:7,
};
export const initialHp = (base: number, role: Role, seats: number) => base + rule("lordBonus", roleCode[role], seats);
