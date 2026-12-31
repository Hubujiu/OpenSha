// Use the same selection entry as the application. Never fabricate a
// draft, exchange someone else's choice, or reduce the size of the pool.
import assert from "node:assert/strict";
import {poolKeys} from "../../content/identity-pool.ts";
import {startChosenProductTable} from "../../standard/product-table.ts";

export function* releaseGames() {
  const roles = new Set(), seats = new Set(), pairs = new Set();
  for (const key of poolKeys) {
    for (const role of ["主公","忠臣","反贼","内奸"]) roles.add(key + "/" + role);
    for (let seat = 0; seat < 5; seat++) seats.add(key + "/" + seat);
    for (const other of poolKeys) if (key < other) pairs.add(key + "/" + other);
  }
  for (let seed = 1; seed <= 512; seed++) {
    const key = poolKeys[(seed - 1) % poolKeys.length];
    const {state, moves} = startChosenProductTable(key,seed);
    assert.equal(moves.length,5);
    assert.equal(state.players[0].general.versionKey,key);
    const before = roles.size + seats.size + pairs.size;
    roles.delete(key + "/" + state.players[0].role);
    for (const p of state.players) {
      const hero = p.general.versionKey;
      assert(poolKeys.includes(hero));
      seats.delete(hero + "/" + p.seat);
      for (const q of state.players) pairs.delete(hero + "/" + q.general.versionKey);
    }
    if (before === roles.size + seats.size + pairs.size) continue;
    yield {seed, scenario:state.scenario, draft:moves};
    if (!roles.size && !seats.size && !pairs.size) return;
  }
  assert.fail("Missing released games " + [...roles,...seats,...pairs].join(", "));
}
