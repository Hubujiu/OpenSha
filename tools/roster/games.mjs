// Use the same selection entry as the application. Never fabricate a
// draft, exchange someone else's choice, or reduce the size of the pool.
import assert from "node:assert/strict";
import {poolKeys} from "../../content/identity-pool.ts";
import {startChosenProductTable} from "../../standard/product-table.ts";

// These are ordinary player choices by revision, including the real
// five-seat draft. All unlisted commands use the regular bot policy.
// Resume immediately before the boundary and play through the result.
export function* timingGames() {
  const borrowSeed = 1404324761;
  const borrow = startChosenProductTable("msgs-359-classic",borrowSeed);
  yield {
    scenario:borrow.state.scenario,seed:borrowSeed,draft:borrow.moves,coldAt:85,
    choices:{12:0,47:8,50:8,51:8,78:9,80:8,85:0},
    checkTiming(g,a,next) {
      assert.equal(g.players[0].general.name,"诸葛亮");
      assert.equal(g.players[1].general.name,"张辽");
      assert.deepEqual(g.players[0].hand,[a.card]);
      assert.equal(g.scenario.cards[a.card].name,"借刀杀人");
      assert.deepEqual([a.target,...a.extra],[1,0]);
      const weapon=g.players[1].equipment.weapon;
      assert.equal(g.scenario.cards[weapon].name,"贯石斧");
      assert.equal(next.players[1].equipment.weapon,undefined);
      assert.deepEqual(next.players[0].hand,[weapon]);
      assert.equal(next.players[0].hp,g.players[0].hp);
      assert.equal(next.prompt.kind,"play");
    },
  };
  const fireSeed = 2950288811;
  const fire = startChosenProductTable("msgs-351-classic",fireSeed);
  yield {
    scenario:fire.state.scenario,seed:fireSeed,draft:fire.moves,coldAt:100,
    choices:{5:5,8:5,16:5,32:11,40:4,42:4,59:5,60:1,61:1,63:2,82:1,97:4,99:3,100:0},
    checkTiming(g,a,next) {
      assert.equal(g.players[0].general.name,"张飞");
      assert.deepEqual(g.players[0].hand,[a.card]);
      assert.equal(g.scenario.cards[a.card].name,"火攻");
      assert.equal(a.target,0);
      assert.deepEqual(next.players[0].hand,[]);
      assert.equal(next.players[0].hp,g.players[0].hp);
      assert.equal(next.prompt.kind,"play");
    },
  };
}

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
