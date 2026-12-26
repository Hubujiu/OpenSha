import { lifeCode } from "./codes.ts";
import type { Game, Player } from "./model.ts";
import { rule } from "./vm.ts";

const operations = { damage:0, loseHp:1, heal:2, loseMaxHp:3, death:4 } as const;
const life = ["alive","dying","dead"] as const;
export type Delta = { kind:number; amount:number };
export type Vitals = { hp:number; cap:number; life:number };

// The very same four programs are used to change the simulation and to
// reconstruct vitals independently during transition certification.
export function nextVitals(v: Vitals, d: Delta): Vitals {
  if (!Number.isSafeInteger(d.kind) || !Number.isSafeInteger(d.amount) || d.kind < 0 || d.amount < 0)
    throw new Error("Invalid health delta");
  const args = [v.hp,v.cap,v.life,d.kind,d.amount];
  if (!rule("healthAllowed",...args)) throw new Error("Illegal health transition");
  return {hp:rule("nextHp",...args),cap:rule("nextCap",...args),life:rule("nextLife",...args)};
}

export function updateVitals(g: Game, p: Player, op: keyof typeof operations, amount: number) {
  const d = {kind:operations[op],amount};
  const next = nextVitals({hp:p.hp,cap:p.maxHp,life:lifeCode[p.life]}, d);
  p.hp = next.hp;
  p.maxHp = next.cap;
  p.life = life[next.life];
  g.changes[p.seat].push(d);
}
