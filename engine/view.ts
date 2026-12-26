import { activeName } from "./ruleset/core.ts";
import type { CardId, General, Seat } from "./cards.ts";
import type { Action, Game, GameEvent, Option, Player, Prompt } from "./model.ts";
import { distance, legalActions } from "./rules.ts";

export type VisiblePlayer = Omit<Player, "hand" | "storage"> & { handSize: number; distance: number; stored: number };
export interface Perspective extends Pick<Game, "scenario" | "revision" | "turn" | "result" | "first" | "winners"> {
  prompt: Exclude<Prompt, { kind: "pick" }> | { kind: "pick"; actor: Seat; title: string; options: Omit<Option,"steps">[] } | null;
  candidates: General[];
  storage: CardId[];
  viewer: Seat;
  hand: CardId[];
  players: VisiblePlayer[];
  remaining: number;
  discarded: number;
  discardPile: readonly CardId[];
  market: readonly CardId[];
  events: readonly GameEvent[];
  actions: Action[];
  abilityTitles: Record<string,string>;
}

/** Neither the bot nor the board receives hidden hands, the seed, future
 * draws or other players' legal actions. Private draws log counts only. */
export function perspective(g: Game, viewer: Seat): Perspective {
  const q = g.prompt;
  return {
    abilityTitles:Object.fromEntries(g.rules.labels.map(l=>[activeName(l.id),l.title])),
    viewer, scenario: g.scenario, revision: g.revision, turn: g.turn, result: g.result, first: g.first, winners: g.winners,
    prompt: q?.kind === "pick" ? { kind: "pick", actor: q.actor, title: q.actor === viewer ? q.title : "选择中",
      options: q.actor !== viewer ? [] : q.options.map(({ steps, ...option }) => option) } : q,
    candidates: g.draft && (viewer === g.first || g.draft.order[0] !== g.first) ? g.draft.pool[viewer] : [],
    storage: [...g.players[viewer].storage],
    hand: [...g.players[viewer].hand], remaining: g.drawPile.length, discarded: g.discardPile.length,
    discardPile: [...g.discardPile], market: [...g.market],
    players: g.players.map(({ hand, storage, ...p }) => ({
      ...p, stored: storage.length, handSize: hand.length, distance: distance(g, viewer, p.seat),
      role: p.seat === viewer || p.seat === g.first || p.life === "dead" || g.result !== null ? p.role : undefined,
      general: g.draft && p.seat !== viewer && p.seat !== g.first ? undefined : p.general,
    })),
    events: g.events,
    actions: g.prompt?.actor === viewer ? legalActions(g) : [],
  };
}
