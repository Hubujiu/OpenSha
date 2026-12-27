import { freeSuit } from "./abilities/filters.ts";
import type { Game, Turn } from "./model.ts";
import { rule } from "./vm.ts";
import { attackBudget } from "./contest/events.ts";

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

export function spend(g: Game, op: keyof typeof modes, cost?:number) {
  const mode = modes[op];
  const extraDrink=op==="drink" && g.turn.drank && g.scenario.training && freeSuit(g,g.players[g.turn.seat],cost);
  if(extraDrink && g.turn.wine)g.turn.reserveWine=(g.turn.reserveWine??0)+1;
  const {budget,bonus:base}=nextUsage(extraDrink?{...g.turn,drank:false}:g.turn,mode,attackBudget(g));
  const extra=g.turn.reserveWine??0;
  const bonus=mode>=1 && mode<=3?base+extra:base;
  if(extra && (mode>=1 && mode<=4 || mode===6)){
    if(mode===6)budget.wine=true;
    g.turn.reserveWine=mode===6?extra-1:0;
  }
  Object.assign(g.turn,budget);
  g.modes.push(mode);
  g.bonuses += bonus;
  return bonus;
}
