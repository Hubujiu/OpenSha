import type { Game } from "./model.ts";
import type { Seat, CardId } from "./cards.ts";
import { perspective, type Perspective } from "./view.ts";

export type TableView = Perspective & { ally?: { seat: Seat; cards: readonly CardId[] } };

// Shared sight belongs only to the local two-player team table. It never
// enters a bot's perspective, public events or the replay format.
export function tableView(g: Game, viewer: Seat): TableView {
  const v = perspective(g, viewer);
  const c = v.contest;
  if (!c || (c.key !== "pairs" && c.key !== "reserves") || g.draft || g.result !== null) return v;
  const me = v.players[viewer];
  if (me.life === "dead" || me.team < 0 || !c.publicSeats[viewer]) return v;
  const ally = v.players.find(p => p.seat !== viewer && p.team === me.team &&
    c.publicSeats[p.seat] && p.life !== "dead" && !p.concealed);
  return ally ? { ...v, ally: { seat: ally.seat, cards: g.players[ally.seat].hand.slice() } } : v;
}
