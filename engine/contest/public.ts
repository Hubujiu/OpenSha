import type { Game } from "../model.ts";
import type { Seat } from "../cards.ts";
import { planFor } from "./types.ts";

export function knowsTeam(g:Game,viewer:Seat,seat:Seat) {
  return !g.contest || g.contest.visible[seat] || viewer===seat || g.result!==null;
}
export function contestView(g:Game,viewer:Seat) {
  const c=g.contest!, key=g.scenario.contest!;
  return {
    key,
    bidding:!!g.draft?.shared?.length && key!=="court",
    recruits:g.draft?.shared && key!=="court" ? g.draft.pool[viewer].slice() : [],
    leaders:c.leaders.filter(s=>knowsTeam(g,viewer,s)),
    home:key==="triad" ? c.home.slice() : [],
    tokens:c.tokens.slice(),
    rage:key==="stratagem" ? c.rage.slice() : [],
    intel:c.intel[viewer].slice(),
    paired:planFor(key).partner,
    offers:c.offers.slice(),
    cells:planFor(key).grid ? c.cells.slice() : [],
    bonds:c.bonds,
    lastDeployment:c.lastDeployment,
    bench:c.benches[viewer].slice(),
    reserveCounts:c.benches.map(row=>row.length),
    entering:c.entering.map(Boolean),
    damage:c.damage,
    stage:c.stage,
    bonus:c.bonus,
    publicSeats:c.visible.slice(),
  };
}
export type ContestView=ReturnType<typeof contestView>;
