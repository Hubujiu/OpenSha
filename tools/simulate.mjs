// node tools/simulate.mjs [games per mode] [bot|random|mixed] [full|arena|key|all|unit|4..8|8x2] [step budget] [first seed] [--json]
import assert from "node:assert/strict";
import { chooseBotAction } from "../engine/bot.ts";
import { act, createGame } from "../engine/game.ts";
import { checkState } from "../engine/invariants.ts";
import { encode, restore } from "../engine/match.ts";
import { perspective } from "../engine/view.ts";
import { table } from "../tests/table.ts";
import { fixture } from "../tests/fixtures.ts";
import { identity } from "../standard/identity.ts";
import { contest,modes } from "../standard/contest.ts";

const count = Number(process.argv[2] ?? 300);
const policy = process.argv[3] ?? "bot";
const layout = process.argv[4] ?? "all";
const budget = Number(process.argv[5] ?? 5000);
const start = Number(process.argv[6] ?? 0);
assert.ok(Number.isInteger(count) && count > 0 && ["bot", "random", "mixed"].includes(policy));
assert.ok(Number.isSafeInteger(budget) && budget > 0);
assert.ok(Number.isInteger(start) && start >= 0 && start + count <= 2 ** 32);
const layouts = [4,5,6,7,8].map(n => identity(n)).concat(identity(8, true));
const requested = layout === "full" ? [...layouts,...modes.map(k=>contest(k))] :
  layout === "arena" ? modes.map(k=>contest(k)) : modes.includes(layout) ? [contest(layout)] :
  layout === "unit" ? [table, fixture] : layout === "all" ? layouts :
  [layout === "8x2" ? identity(8,true) : identity(Number(layout))];
for (const scenario of requested) {
  const wins = {};
  const prompts = {};
  let steps = 0, turns = 0, capped = 0, ties = 0, restored=0;
  let longest = { seed:start, steps:0 };
  for (let seed = start; seed < start + count; seed++) {
    const game=scenario.contest==="auction" ? contest("auction",undefined,seed%4) : scenario;
    let state = createGame(game, seed);
    const moves = [];
    let rng = seed;
    checkState(state);
    // The test harness has a budget. The engine never forces a tie.
    while (state.prompt && moves.length < budget) {
      const { kind, actor } = state.prompt;
      prompts[kind] = (prompts[kind] ?? 0) + 1;
      const view = perspective(state, actor);
      rng = (Math.imul(22695477, rng) + 1) >>> 0;
      const random = policy === "random" || (policy === "mixed" && (rng >>> 30) === 0);
      if(random && policy==="mixed")rng=(Math.imul(22695477,rng)+1)>>>0;
      const action = random ? view.actions[Math.floor(rng / 2 ** 32 * view.actions.length)] : chooseBotAction(view);
      moves.push(action);
      try { state = act(state, action); } catch (error) {
        console.error({ scenario: game.id, seed, step: state.revision, action, prompt: state.prompt });
        throw error;
      }
      checkState(state);
    }
    // Check full replay for a sample, including all events and future deck order.
    if ((seed - start) % 19 === 0) {
      assert.deepEqual(restore(game, encode({ state, moves })).state, state);
      restored++;
    }
    if (moves.length > longest.steps) longest = { seed, steps:moves.length };
    steps += moves.length;
    turns += state.turn.number;
    if (state.result === null) {
      capped++;
      console.error({ seed, budget, last: moves.slice(-4), prompt: state.prompt?.kind, turn: state.turn });
    }
    else if (state.result === "draw") ties++;
    else wins[state.result] = (wins[state.result] ?? 0) + 1;
  }
  const row={scenario:scenario.id,policy,count,start,wins,capped,ties,steps,longest,restored,avgTurns:turns/count,prompts};
  console.log(process.argv.includes("--json")?JSON.stringify(row):row);
  if (capped) process.exitCode = 1;
}
