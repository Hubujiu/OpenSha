import { cardAdvice } from "./ruleset/advice.ts";
import { activeName } from "./ruleset/core.ts";
import type { CardId, General, Seat } from "./cards.ts";
import type { Action, Game, GameEvent, Option, Player, Prompt } from "./model.ts";
import { attackRange, distances, legalActions, turnLimit } from "./rules.ts";
import { contestView, knowsTeam } from "./contest/public.ts";
import type { ContestView } from "./contest/public.ts";
import { draftOptions } from "./contest/opening.ts";

export type VisiblePlayer = Omit<Player, "hand" | "storage"> & { range:number; limit:number; handSize: number; distance: number; stored: number };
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
  advice?: readonly number[];
  declined?:readonly string[];
  abilityTitles: Record<string,string>;
  contest?:ContestView;
}

/** Neither the bot nor the board receives hidden hands, the seed, future
 * draws or other players' legal actions. Private draws log counts only. */
export function perspective(g: Game, viewer: Seat): Perspective {
  if(!Number.isSafeInteger(viewer) || !g.players[viewer]) throw new Error("Unknown seat");
  const q = g.prompt;
  const measure=distances(g);
  const view:Perspective={
    ...(g.contest ? {contest:contestView(g,viewer)} : {}),
    abilityTitles:Object.fromEntries(g.rules.labels.map(l=>[activeName(l.id),l.title])),
    viewer, scenario: g.scenario, revision: g.revision, turn: g.turn, result: g.result, first: g.first, winners: g.winners,
    prompt: q?.kind === "pick" ? { kind: "pick", actor: q.actor, title: q.actor === viewer ? q.title : "选择中",
      options: q.actor !== viewer ? [] : q.options.map(({ steps, ...option }) => option) } : q,
    candidates: g.draft && (g.contest ? q?.actor===viewer : viewer === g.first || g.draft.order[0] !== g.first) ?
      draftOptions(g,viewer).slice() : [],
    storage: [...g.players[viewer].storage],
    hand: [...g.players[viewer].hand], remaining: g.drawPile.length, discarded: g.discardPile.length,
    discardPile: [...g.discardPile], market: [...g.market],
    players: g.players.map(({hand,storage,...p}) => {
      const known=g.contest ? knowsTeam(g,viewer,p.seat) :
        p.seat===viewer || p.seat===g.first || p.life==="dead" || g.result!==null;
      const hide=p.seat!==viewer && (g.draft ? (!!g.contest && g.scenario.contest!=="court") || p.seat!==g.first : p.concealed && !known);
      const original=g.players[p.seat];
      return {...p,range:attackRange(g,original),limit:turnLimit(g,original),stored:storage.length,handSize:hand.length,distance:measure(viewer,p.seat),
        team:g.contest && !known ? -1 : p.team,role:known?p.role:undefined,
        general:hide?undefined:p.general,partner:hide?undefined:p.partner};
    }),
    events: g.events,
    actions: g.prompt?.actor === viewer ? legalActions(g) : [],
  };
  if(g.attempts?.actor===viewer && g.attempts.declined.length)view.declined=g.attempts.declined.slice();
  const advice=cardAdvice(view,g.rules.rules);
  if(advice)view.advice=advice;
  return view;
}
