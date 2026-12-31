import {submit} from "../engine/match.ts";
import type {Match} from "../engine/match.ts";
import type {Action, Game} from "../engine/model.ts";
import {yieldBetweenActions} from "./yield.ts";

// Exercise the same submit path as the UI. Give NSH time to dispatch
// timers between batches, including before an immediate save and restore.
export async function replayUntil(m: Match, stop: number, decide: (g: Game) => Action) {
  while (m.state.revision < stop) {
    m = submit(m, decide(m.state));
    if (m.state.revision % 24 === 0) await yieldBetweenActions();
  }
  await yieldBetweenActions();
  return m;
}
