import { productionCatalog } from "../content/identity-pool.ts";
import { openingDeck } from "../engine/deck.ts";
import { fiveSeatTable } from "./five-seat-table.ts";
export { automatic, draftBots, localDecision } from "./five-seat-table.ts";

export const {
  layout: productLayout,
  start: startProductTable,
  swap: swapProductVersion,
  choose: startChosenProductTable,
} = fiveSeatTable(productionCatalog);

export const productCards = Object.freeze(openingDeck(productLayout).map(id => productLayout.cards[id]));
