import type { General } from "../engine/cards.ts";
import { displayOrder } from "../content/compiled/release.ts";

const orders = new Map(displayOrder);

// Layout order is part of old replays. Only arrange skills already visible
// to this viewer. Acquired skills follow the remaining printed ones.
export function displaySkills(general?: General, visible = general?.skills ?? []): readonly string[] {
  const order = general?.versionKey && orders.get(general.versionKey);
  if (!order) return visible;
  return [...order.filter(key => visible.includes(key)), ...visible.filter(key => !order.includes(key))];
}
