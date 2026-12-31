import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, truncateSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { chooseBotAction, encode, newMatch, perspective, submit } from "../../engine/index.ts";
import { scenarioId } from "../../engine/ruleset/pack.ts";
import { contest } from "../../standard/contest.ts";
import { identity } from "../../standard/identity.ts";
import { summarize } from "./index.mjs";

const cli = fileURLToPath(new URL("./index.mjs", import.meta.url));
const scratch = fileURLToPath(new URL("../../.nsh/replay-summary/", import.meta.url));
const seed = 72653144;

function play(layout, steps) {
  let m = newMatch(layout, seed);
  for (let i = 0; i < steps && m.state.prompt; i++) {
    const view = perspective(m.state, m.state.prompt.actor);
    m = submit(m, chooseBotAction(view));
  }
  return m;
}

function fixture(t, contents) {
  mkdirSync(scratch, { recursive: true });
  const dir = mkdtempSync(join(scratch, "test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "PRIVATE-FILENAME 存档.json");
  writeFileSync(path, contents);
  return path;
}

function run(...args) {
  const p = spawnSync(process.execPath, [cli, ...args], { encoding: "utf8", timeout: 30_000 });
  assert.ifError(p.error);
  assert.equal(p.signal, null);
  assert.doesNotMatch(p.stdout + p.stderr, /PRIVATE-|72653144|\.mjs:\d+|\.ts:\d+/);
  return p;
}

test("only the five public fields for all six standard layouts, including a partial draft", async () => {
  for (const [players, doubleSpy] of [[4, false], [5, false], [6, false], [7, false], [8, false], [8, true]]) {
    const cfg = identity(players, doubleSpy);
    for (const steps of [0, 1, 33]) {
      const m = play(cfg, steps);
      assert.equal(m.moves.length, steps);
      assert.deepEqual(await summarize(encode(m)), {
        players, doubleSpy, round: m.state.turn.round, steps, finished: false,
      });
    }
  }
});

test("completed match across history pages has no winners, events or other private data", t => {
  const m = play(identity(8, true), 5000);
  assert.notEqual(m.state.result, null);
  assert.ok(m.moves.length > 32);
  const path = fixture(t, encode(m));
  const before = statSync(path);
  const p = run("--json", path);
  assert.equal(p.status, 0);
  assert.equal(p.stderr, "");
  assert.deepEqual(JSON.parse(p.stdout), {
    players: 8, doubleSpy: true, round: m.state.turn.round, steps: m.moves.length, finished: true,
  });
  assert.equal(readFileSync(path, "utf8"), encode(m));
  assert.equal(statSync(path).mtimeMs, before.mtimeMs);
});

test("default share text and explicit path separator work with an absolute path and UTF-8 BOM", t => {
  const path = fixture(t, "\ufeff" + encode(play(identity(8, true), 1)));
  const p = run("--", path);
  assert.equal(p.status, 0);
  assert.equal(p.stderr, "");
  assert.equal(p.stdout.trim(), "8 人双内身份局 · 准备开局 · 已提交 1 步 · 未终局");
});

test("engine-compatible v1 and v2 replays use the same summary as v3", async () => {
  const cfg = identity(5);
  const m = play(cfg, 53);
  const expected = await summarize(encode(m));
  const old = { version: 1, seed, scenario: cfg.id, moves: m.moves };
  assert.deepEqual(await summarize(JSON.stringify(old)), expected);
  const v2 = { ...old, version: 2, rules: scenarioId(cfg, m.state.rules) };
  assert.deepEqual(await summarize(JSON.stringify(v2)), expected);
  await assert.rejects(summarize(JSON.stringify({ ...old, rules: "PRIVATE-PACK" })), /无法验算/);
  await assert.rejects(summarize(JSON.stringify({ ...v2, rules: "PRIVATE-PACK" })), /无法验算/);
});

test("replays are verified to the last step, never inferred from a snapshot or a move count", async () => {
  const data = JSON.parse(encode(play(identity(6), 41)));
  const bad = structuredClone(data.moves);
  bad.at(-1)[0] += 1;
  for (const override of [
    { moves: bad }, { moves: Array(50001).fill([]) }, { version: 99 },
    { rules: "PRIVATE-RULES" }, { scenario: "PRIVATE-LAYOUT" },
    { state: { result: "PRIVATE-WINNER" } }, { rulePack: "PRIVATE-PACK" },
    { code: "PRIVATE-CODE" }, { moves: "PRIVATE-MOVES" },
  ]) await assert.rejects(summarize(JSON.stringify({ ...data, ...override })), /无法验算/);
  await assert.rejects(summarize(encode(newMatch(contest("duel"), seed))), /无法验算/);
});

test("failures never echo input or path, return no partial summary, and do not rewrite the file", t => {
  const text = encode(play(identity(4), 2));
  const data = JSON.parse(text);
  data.moves[1][1] = "PRIVATE-ACTOR";
  for (const content of [
    text.slice(0, -2), JSON.stringify(data), "PRIVATE-PAYLOAD",
    Buffer.concat([Buffer.from(text), Buffer.from([0xff])]),
  ]) {
    const path = fixture(t, content);
    const p = run("--json", path);
    assert.equal(p.status, 1);
    assert.equal(p.stdout, "");
    assert.match(p.stderr, /无法验算|无法读取/);
    assert.deepEqual(readFileSync(path), Buffer.from(content));
  }
  const missing = run(join(scratch, "PRIVATE-NOT-FOUND"));
  assert.equal(missing.status, 1);
  assert.equal(missing.stdout, "");
});

test("byte limit accepts exactly 12,000,000 bytes and rejects one more", t => {
  const text = encode(play(identity(4), 0));
  const path = fixture(t, text + " ".repeat(12_000_000 - Buffer.byteLength(text)));
  assert.equal(run(path).status, 0);
  truncateSync(path, 12_000_001);
  const p = run(path);
  assert.equal(p.status, 1);
  assert.equal(p.stdout, "");
  assert.match(p.stderr, /12,000,000/);
  assert.equal(statSync(path).size, 12_000_001);
});

test("help and invalid usage are distinct from a bad save", () => {
  const help = run("--help");
  assert.equal(help.status, 0);
  assert.match(help.stdout, /--json/);
  assert.match(help.stdout, /12,000,000/);
  for (const args of [[], ["--show-hand"], ["--json", "a", "b"]]) {
    const p = run(...args);
    assert.equal(p.status, 2);
    assert.equal(p.stdout, "");
    assert.match(p.stderr, /用法/);
  }
});

test("new and historical five-seat pools disclose only the same public counters", async () => {
  const { installedIdentity, heroScenarioById, heroIdentity, heroPoolIdentity } = await import("../../standard/unified-identity.ts");
  const { poolKeys } = await import("../../content/installed-pool.ts");
  const { heroCompositions } = await import("../../content/hero-compositions.ts");
  const full=installedIdentity(), subset=installedIdentity(poolKeys.slice(-5).toReversed());
  const layouts=[full, subset, heroScenarioById(subset.id.replace("pool-3-", "pool-2-")),
    heroIdentity(poolKeys.at(-1)), ...heroCompositions.map(h=>heroPoolIdentity(h.key))];
  for(const layout of layouts){
    for(const steps of [1,20]){
      const m=play(layout,steps);
      const text=encode(m);
      assert.deepEqual(await summarize(text),{
        players:5,doubleSpy:false,round:m.state.turn.round,steps,finished:false,
      });
      const changed=JSON.parse(text);
      changed.scenario=layout.id===full.id?subset.id:full.id;
      await assert.rejects(summarize(JSON.stringify(changed)),/无法验算/);
    }
  }
});
