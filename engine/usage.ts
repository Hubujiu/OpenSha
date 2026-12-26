import type { Game, Turn } from "./model.ts";
import { rule } from "./vm.ts";

type Budget = Pick<Turn, "attacks" | "drank" | "wine" | "pending">;
const modes = { drink:0, attack:1, unlimited:2, forced:3, expire:4, resolve:5, fizzle:6 } as const;

export function nextUsage(v: Budget, mode: number, limit = 1) {
  const args = [v.attacks,+v.drank,+v.wine,mode];
  if (!rule("usageAllowed",...args,limit,+v.pending)) throw new Error("Illegal use budget transition");
  return {
    budget:{ attacks:rule("nextCount",...args), drank:!!rule("nextDrank",...args), wine:!!rule("nextWine",...args),
      pending:!!rule("nextPending",...args) },
    bonus:rule("boost",...args),
  };
}

export function spend(g: Game, op: keyof typeof modes) {
  const mode = modes[op];
  const { budget, bonus } = nextUsage(g.turn,mode,g.scenario.attackLimit);
  Object.assign(g.turn,budget);
  g.modes.push(mode);
  g.bonuses += bonus;
  return bonus;
}
