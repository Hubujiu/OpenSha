import { scenarioId } from "./ruleset/pack.ts";
import type { Scenario } from "./cards.ts";
import { act, createGame } from "./game.ts";
import type { Action, Game } from "./model.ts";

export interface Match {
  state: Game;
  moves: readonly Action[];
}

export function newMatch(scenario: Scenario, seed: number): Match {
  return { state: createGame(scenario, seed), moves: [] };
}

export function submit(match: Match, action: Action): Match {
  return { state: act(match.state, action), moves: [...match.moves, action] };
}

export type Submission =
  | { accepted:true; match:Match }
  | { accepted:false; match:Match; reason:string };

/** Transactional front end for callers that want the rollback semantics
 * of Kernel.commit. A rejection appends neither a move nor a revision. */
export function trySubmit(match: Match, action: Action): Submission {
  try {
    return {accepted:true,match:submit(match,action)};
  } catch (error) {
    return {accepted:false,match,reason:error instanceof Error ? error.message : String(error)};
  }
}

// A save records choices, not arbitrary snapshots or executable callbacks.
// Replaying also reconstructs pending responses and the exact PRNG state.
const VERSION = 2;
export function encode(match: Match): string {
  const { seed, scenario } = match.state;
  return JSON.stringify({ version: VERSION, seed, scenario: scenario.id, rules: scenarioId(scenario,match.state.rules), moves: match.moves });
}

export function restore(scenario: Scenario, text: string): Match {
  if (text.length > 12_000_000) throw new Error("Save too large");
  const data = JSON.parse(text);
  const legacy = data?.version === 1 && scenario.rulePack === undefined;
  if ((!legacy && data?.version !== VERSION) || !Number.isInteger(data.seed) ||
      data.scenario !== scenario.id || !Array.isArray(data.moves) || data.moves.length > 10000) {
    throw new Error("Unsupported save");
  }
  let state = createGame(scenario, data.seed);
  if (!legacy && data.rules !== scenarioId(scenario,state.rules)) throw new Error("Different rule pack");
  for (const action of data.moves) {
    if (action === null || typeof action !== "object") throw new Error("Invalid move");
    state = act(state, action);
  }
  return { state, moves: data.moves };
}
