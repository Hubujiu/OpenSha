import assert from "node:assert/strict";
import { test } from "node:test";
import { poolKeys } from "../content/identity-pool.ts";
import { heroCompositions } from "../content/hero-compositions.ts";
import { pip } from "../engine/cards.ts";
import { newMatch } from "../engine/match.ts";
import { perspective } from "../engine/view.ts";
import { scenarioId } from "../engine/ruleset/pack.ts";
import { identity } from "../standard/identity.ts";
import { pilotIdentity } from "../standard/hero-pilot.ts";
import { productHeroes } from "../standard/product-heroes.ts";
import { productLayout, swapProductVersion } from "../standard/product-table.ts";
import { heroPoolIdentity, heroScenarioById, unifiedIdentity } from "../standard/unified-identity.ts";
import { instruction, message, skillCaption } from "../ui/labels.ts";
import {
  PRODUCT_LAYOUT_INDEX, automatic, draftBots, layoutIndex, layoutName, layouts, lineup,
  load, loadAsync, localDecision, serialize, startChosenProductTable, startProductTable, startTable,
} from "../ui/session.ts";

const versions = s => s.identity.generals.map(h => h.versionKey);
const roles = state => state.players.map(p => p.role);

test("public skill captions translate complete registered keys without changing prompts or events", () => {
  const key = "msgs-1065-classic/sk-4656";
  const prompt = Object.freeze({kind:"pick",actor:0,title:key+" · 八卦阵"});
  const event = Object.freeze({type:"skill",actor:0,name:key});
  const view = {viewer:0,scenario:productLayout,prompt};
  assert.equal(instruction(view), "强袭 · 八卦阵");
  assert.equal(message(view,event), "你发动「强袭」");
  assert.equal(message(view,{type:"judge",actor:0,name:key,card:0}),
    "你判定强袭 · "+pip(productLayout.cards[0]));
  assert.equal(skillCaption(key), "强袭");
  assert.equal(skillCaption("发动"+key), "发动强袭");
  assert.equal(skillCaption("界典韦 · "+key), "界典韦 · 强袭");
  for (const label of ["护驾 · 八卦阵","取消",key+"1","别名"+key,"发动"+key+"/other"]) {
    assert.equal(skillCaption(label),label);
  }
  const observer = {...view,viewer:1,players:[{general:{name:"界典韦"}}]};
  assert.equal(instruction(observer), "界典韦 思考中");
  assert.equal(prompt.title,key+" · 八卦阵");
  assert.equal(event.name,key);
});

async function roundTrip(m, index) {
  const text = serialize(m);
  for (const replay of [load(text), await loadAsync(text)]) {
    assert.equal(layoutIndex(replay.state.scenario), index);
    assert.equal(serialize(replay), text);
    assert.deepEqual(replay.state, m.state);
  }
}

test("the lobby, indexed table and random draft share the admitted five-seat scenario", async () => {
  assert.equal(PRODUCT_LAYOUT_INDEX, 1);
  assert.equal(layouts[1], productLayout);
  assert.ok(Object.isFrozen(layouts));
  assert.deepEqual(productLayout, unifiedIdentity());
  assert.equal(poolKeys.length, 79);
  assert.deepEqual(versions(layouts[1]), poolKeys);
  assert.deepEqual(layouts[1].identity.generals, productHeroes.map(h => h.general));
  assert.equal(layoutName(1), "5 人");
  for (const seed of [0, 2, 8, 11, 0xffffffff]) {
    const indexed = startTable(1, seed), direct = startProductTable(seed);
    assert.equal(indexed.state.scenario, productLayout);
    assert.equal(serialize(indexed), serialize(direct));
    assert.deepEqual(indexed.state, direct.state);
    await roundTrip(indexed, 1);
  }
});

test("swapping any pair only exchanges the two admitted versions in a frozen roster", () => {
  const original = poolKeys.slice();
  for (const first of original) for (const selected of original) {
    const result = swapProductVersion(first, selected);
    assert.ok(Object.isFrozen(result));
    assert.deepEqual(result, original.map(k => k === first ? selected : k === selected ? first : k));
  }
  assert.deepEqual(poolKeys, original);
});

test("a non-lord waits for their own public draft and can choose a version already picked by a bot", async () => {
  const seed = 2, opening = newMatch(productLayout, seed);
  const before = perspective(opening.state, 0);
  assert.notEqual(before.first, 0);
  assert.deepEqual(before.candidates, []);
  assert.deepEqual(before.actions, []);
  const m = startProductTable(seed), view = perspective(m.state, 0);
  assert.deepEqual(m.state, draftBots(opening).state);
  assert.deepEqual(view.prompt, {kind:"draft", actor:0});
  assert.equal(view.candidates.length, 3);
  assert.deepEqual(view.actions.map(a => [a.type, a.actor, a.index]), [["choose",0,0],["choose",0,1],["choose",0,2]]);
  assert.ok(m.moves.some(a => a.actor !== view.first));
  for (const p of view.players) {
    if (p.seat !== 0 && p.seat !== view.first) {
      assert.equal(p.role, undefined);
      assert.equal(p.general, undefined);
    }
    assert.ok(!("hand" in p));
  }
  for (const field of ["draft","seed","rng","drawPile","initialOrder"]) assert.ok(!(field in view));
  const first = view.candidates[0].versionKey;
  const selected = view.players[view.first].general.versionKey;
  const chosen = startChosenProductTable(selected, seed);
  assert.equal(chosen.state.players[0].general.versionKey, selected);
  assert.equal(chosen.state.players[view.first].general.versionKey, first);
  assert.equal(chosen.moves.length, 5);
  assert.equal(chosen.state.draft, null);
  assert.deepEqual(roles(chosen.state), roles(opening.state));
  await roundTrip(chosen, 1);

  for (const invalid of [null, {...view.actions[0], at:view.revision + 1}]) {
    const rejected = localDecision(m, invalid);
    assert.equal(rejected.accepted, false);
    assert.equal(rejected.match, m);
  }
  const manual = localDecision(m, view.actions[0]);
  assert.equal(manual.accepted, true);
  assert.equal(serialize(startChosenProductTable(first, seed)), serialize(manual.match));
});

test("all 79 choices preserve the original roles and the entire shuffled opening deck", () => {
  for (const seed of [0, 2]) {
    const opening = startProductTable(seed);
    const view = perspective(opening.state, 0);
    const first = view.candidates[0].versionKey;
    const manual = localDecision(opening, view.actions[0]);
    assert.equal(manual.accepted, true);
    // Some first-turn programs draw or inspect more cards before pausing.
    // Compare the kernel's recorded shuffle before those effects.
    const {initialOrder} = manual.match.state;
    assert.equal(initialOrder.length, productLayout.cards.length);
    for (const selected of poolKeys) {
      const m = startChosenProductTable(selected, seed);
      assert.equal(m.state.seed, seed);
      assert.equal(m.state.first, view.first);
      assert.equal(m.state.players[0].general.versionKey, selected);
      assert.equal(new Set(m.state.players.map(p => p.general.versionKey)).size, 5);
      assert.deepEqual(versions(m.state.scenario), swapProductVersion(first, selected));
      assert.deepEqual(roles(m.state), roles(opening.state));
      assert.deepEqual(m.state.initialOrder, initialOrder);
      assert.equal(m.moves.length, 5);
      assert.deepEqual(m.moves.find(a => a.actor === 0), view.actions[0]);
    }
  }
});

test("original five-seat saves keep their 25-version roster, including a mid-draft save", async () => {
  const old = identity(5);
  assert.equal(old.id, "identity-1-5-1");
  assert.equal(old.identity.generals.length, 25);
  assert.notEqual(old.id, productLayout.id);
  let m = newMatch(old, 2);
  for (let i = 0; i < 6; i++) {
    await roundTrip(m, 1);
    m = automatic(m);
  }
  const v1 = {version:1, scenario:old.id, seed:2, moves:m.moves};
  const v2 = {...v1, version:2, rules:scenarioId(old, m.state.rules)};
  for (const archive of [JSON.stringify(v1), JSON.stringify(v2)]) {
    for (const restored of [load(archive), await loadAsync(archive)]) {
      assert.deepEqual(restored.state, m.state);
      assert.equal(layoutIndex(restored.state.scenario), 1);
    }
  }
});

test("every other identity layout and contest, including all auction bids, survives restoration", async () => {
  for (const [index, count] of [4, 5, 6, 7, 8, 8].entries()) {
    const s = identity(count, index === 5);
    assert.equal(layoutIndex(s), index);
    if (index !== 1) {
      const fresh = startTable(index, 2);
      assert.equal(fresh.state.scenario.id, s.id);
      await roundTrip(fresh, index);
    }
    if (index !== 5) await roundTrip(newMatch(pilotIdentity(count), 1), count - 4);
  }
  for (const [i, mode] of lineup.entries()) {
    for (const bid of mode === "auction" ? [0,1,2,3] : [0]) {
      const m = startTable(6 + i, 2, bid);
      assert.equal(m.state.scenario.contest, mode);
      assert.equal(m.state.scenario.opener ?? 0, bid);
      await roundTrip(m, 6 + i);
    }
  }
  for (const row of heroCompositions) await roundTrip(newMatch(heroPoolIdentity(row.key), 2), 1);
  const subset = unifiedIdentity(poolKeys.slice(0, 7).reverse());
  const previous = heroScenarioById(subset.id.replace("identity-pool-3-", "identity-pool-2-"));
  assert.notEqual(previous.id, subset.id);
  for (const s of [subset, previous]) await roundTrip(newMatch(s, 2), 1);
});

test("invalid selection, layout, opener, seed and save binding never fall back to a default", async () => {
  for (const key of ["", "msgs-3120-classic-alt", null, 0, {}, undefined]) {
    assert.throws(() => startChosenProductTable(key, 1));
    assert.throws(() => swapProductVersion(poolKeys[0], key));
    assert.throws(() => swapProductVersion(key, poolKeys[0]));
  }
  for (const bad of [NaN, Infinity, -1, 1.5, "1", null, false, layouts.length]) {
    assert.throws(() => startTable(bad, 1));
    assert.throws(() => layoutName(bad));
    assert.throws(() => startTable(6 + lineup.indexOf("auction"), 1, bad));
  }
  for (const bad of [NaN, Infinity, -1, 1.5, "1", null, false, undefined, 0x100000000]) {
    assert.throws(() => startTable(1, bad));
    assert.throws(() => startChosenProductTable(poolKeys[0], bad));
  }
  assert.throws(() => startTable(1, 1, 1));
  assert.throws(() => startTable(6 + lineup.indexOf("auction"), 1, 4));
  assert.equal(layoutIndex({...productLayout, id:"unknown"}), -1);
  assert.equal(layoutIndex({...productLayout, seats:productLayout.seats.slice(1)}), -1);
  assert.equal(layoutIndex({...layouts[6], id:"unknown"}), -1);
  const original = JSON.parse(serialize(startProductTable(2)));
  assert.throws(() => load([JSON.stringify(original)]));
  for (const scenario of [undefined, null, false, [], "unknown", "identity-1-5-1", "identity-1-5-2",
    "identity-pool-3-5-1.1.1.1.1", "contest-1-auction-4", unifiedIdentity(poolKeys.slice().reverse()).id]) {
    const text = JSON.stringify({...original, scenario});
    assert.throws(() => load(text));
    await assert.rejects(loadAsync(text));
  }
});
