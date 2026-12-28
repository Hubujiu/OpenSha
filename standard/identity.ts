import type { General, Role, Scenario } from "../engine/cards.ts";
import { pack } from "./pack.ts";
import { rule } from "../engine/vm.ts";
import { heroCatalog } from "../content/hero-catalog.ts";
import { sealScenario } from "../engine/ruleset/pack.ts";

export const generals: readonly General[] = Object.freeze(heroCatalog
  .filter(row => row.general.versionKey === undefined).map(row => row.general));

/** Role order below specifies counts only. Each game shuffles roles. */
export function identity(count = 5, doubleSpy = false): Scenario {
  if (!Number.isInteger(count) || count < 4 || count > 8 || (doubleSpy && count !== 8)) {
    throw new Error("Unsupported identity layout");
  }
  const roles: Role[] = ["主公", "忠臣", "内奸"];
  if (rule("loyalCount",count) === 2) roles.push("忠臣");
  if (doubleSpy) roles.push("内奸");
  while (roles.length < count) roles.push("反贼");
  return sealScenario({
    id: `identity-1-${count}-${doubleSpy ? 2 : 1}`,
    seats: roles.map((_, team) => ({ team, maxHp: 4 })),
    cards: pack, initialHand: 4, drawCount: 2, attackLimit: 1, baseRange: 1,
    identity: { roles, generals },
  });
}
