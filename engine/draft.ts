import type { General, Seat } from "./cards.ts";
import type { Game } from "./model.ts";
import { localDraftLimits } from "./generated.ts";
import { shuffle } from "./zones.ts";

// Codes match the formal model. All actors are local, and seat zero is
// human. The lord picks first. Only the current actor can see an offer.
export const offerSize = (role: number, remaining: number) =>
  Math.min(remaining, localDraftLimits[role] ?? 0);

export function localOrder(first: Seat) {
  return [first, ...[0,1,2,3,4].filter(seat => seat !== first)];
}

// Shuffle independent rankings before prompting. Removing already selected
// versions from a uniformly shuffled list gives a uniform ranking of the
// remainder. This also keeps the deck stream independent of all choices.
export function rankOffers(g: Game, shuffled: General[]) {
  const pool = g.players.map(({seat}) => {
    const row = shuffled.slice();
    if (seat !== g.first && seat !== 0) shuffle(g, row);
    return row;
  });
  return {pool, order:localOrder(g.first)};
}
