import type { General } from "../engine/cards.ts";
import { displayOrder } from "../content/compiled/release.ts";

const orders = new Map(displayOrder);

// Only reorder visible skills for display. Keep the command order intact
// and place acquired skills after the remaining printed ones.
export function displaySkills(general?: General, visible = general?.skills ?? []): readonly string[] {
  const order = general?.versionKey && orders.get(general.versionKey);
  if (!order) return visible;
  return [...order.filter(key => visible.includes(key)), ...visible.filter(key => !order.includes(key))];
}
