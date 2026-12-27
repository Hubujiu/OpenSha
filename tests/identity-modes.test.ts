import { expect, open, test } from "nsh/test";
import type { Scenario } from "../engine/cards.ts";
import { LegacyCourtPenalty } from "../engine/contest/types.ts";
import { createGame } from "../engine/game.ts";
import { checkState } from "../engine/invariants.ts";
import { submit } from "../engine/match.ts";
import type { Game } from "../engine/model.ts";
import { legacyCourtIdentity } from "../engine/ruleset/pack.ts";
import { perspective } from "../engine/view.ts";
import { contest } from "../standard/contest.ts";
import { identity } from "../standard/identity.ts";
import { MEDIA_KEY } from "../ui/media.ts";
import { load, SAVE_KEY, serialize } from "../ui/session.ts";
import { choose, dead, equip, play, respond, take } from "./position.ts";

// Original v3 commands from an unmodified table. The final pass lets the
// hidden loyalist die while the open loyalist is still alive.
function oldCourt() {
  const scenario = contest("court"), seed = 145;
  return { version: 3, seed, scenario: scenario.id,
    rules: legacyCourtIdentity(scenario, createGame(scenario, seed).rules),
    moves: [
      [0,1,0,0],[1,2,0,0],[2,3,0,0],[3,4,0,2],[4,5,0,0],[5,6,0,0],[6,7,0,0],[7,0,0,0],
      [8,1,4],[9,1,0,1],[10,1,5,18],[11,2,4],[12,2,5,63],[13,2,5,78],[14,2,5,13],
      [15,3,2,82,null,null,null,null],[16,3,2,98,4,null,null,null],[17,3,7],[18,5,7],[19,4,7],
      [20,3,2,35,4,null,null,null],[21,4,7],[22,4,7],[23,0,7],
    ] };
}

test("明忠 upgrades an unchanged v3 prefix and a hidden lord's kill stays private", () => {
  const old = oldCourt();
  old.moves.pop();
  const before = load(JSON.stringify(old));
  expect(before.state.contest!.checkingLegacyCourt).toBe(undefined);
  expect(JSON.parse(serialize(before)).rules === old.rules).toBe(false);
  expect(() => load(JSON.stringify({ ...old, rules: old.rules + "!" }))).toThrow();
  expect(() => load(JSON.stringify({ ...old, scenario: contest("stratagem").id }))).toThrow();
  const next = submit(before, { type: "pass", actor: 0, at: 23 });
  const v = perspective(next.state, 0);
  expect(v.players[1].role).toBe("忠臣");
  expect(v.players[4].life).toBe("dead");
  expect(v.players[4].role).toBe("忠臣");
  expect(v.players[3].role).toBe(undefined);
  expect(v.players[3].team).toBe(-1);
  expect(v.players[3].handSize).toBe(3);
  expect(v.contest!.leaders).toEqual([]);
  expect(v.events.some(e => e.type === "penalty")).toBe(false);
  expect(load(serialize(next))).toEqual(next);
});

test("明忠 rejects an already changed v3 position without overwriting the save", async () => {
  const text = JSON.stringify(oldCourt());
  let error: unknown;
  try { load(text); } catch (e) { error = e; }
  expect(error instanceof LegacyCourtPenalty).toBe(true);
  const app = await open("../App.tsx", { storage: { [SAVE_KEY]: text } });
  await app.press("启动游戏");
  await app.waitFor("id:new");
  expect(app.shows("id:resume")).toBe(false);
  expect(app.texts().some(t => t.includes("旧版明忠"))).toBe(true);
  expect(app.storage()[SAVE_KEY]).toBe(text);
});

// Remove rescue cards and character reactions without changing the seating.
function table(scenario: Scenario, seed = 53) {
  let g = createGame(scenario, seed);
  while (g.draft) g = choose(g);
  while (g.prompt?.kind === "pick" && g.prompt.title === "置换起手牌") g = choose(g);
  expect(g.prompt?.kind).toBe("play");
  g.drawPile = scenario.cards.map((_, i) => i);
  g.discardPile = [];
  for (const p of g.players) {
    p.hand = [];
    p.general = scenario.identity ? undefined : { ...p.general!, skills: [] };
  }
  checkState(g);
  return g;
}

function lethal(g: Game, target: number, source: number | null = null) {
  const players = g.players.map(p => p.seat === target ? { ...p, hp: 1 } : p);
  return choose({ ...g, players, prompt: { kind: "pick", actor: g.turn.seat, title: "fixture",
    options: [{ label: "damage", steps: [
      { kind: "damage", target, source, damage: 1, nature: "normal", spread: false },
      { kind: "resume" },
    ] }] } });
}

function court() {
  const g = table(contest("court")), lord = g.contest!.leaders[0];
  const loyal = g.players.find(p => p.role === "忠臣" && p.seat !== g.first)!.seat;
  const rebel = g.players.find(p => p.role === "反贼")!.seat;
  for (const seat of [lord, rebel]) g.players[seat].hand.push(take(g, "杀"));
  equip(g, lord, "青釭剑");
  g.players[lord].delays.push({ card: take(g, "乐不思蜀"), source: rebel });
  return { g, lord, loyal, rebel };
}

test("明忠 a non-lord kill reveals only the dead loyalist", () => {
  const { g, lord, loyal, rebel } = court();
  const next = lethal(g, loyal, rebel);
  expect(next.players[rebel].hand).toHaveLength(1);
  expect(next.events.some(e => e.type === "penalty")).toBe(false);
  expect(perspective(next, rebel).players[lord].role).toBe(undefined);
});

test("明忠 the open loyalist's death reveals and penalizes their lord immediately", () => {
  const { g, lord, rebel } = court();
  const next = lethal(g, g.first, lord);
  expect(perspective(next, rebel).players[lord].role).toBe("主公");
  expect(next.players[lord]).toMatchObject({ hand: [], equipment: {} });
  expect(next.players[lord].delays).toHaveLength(1);
  expect(next.events.filter(e => e.type === "penalty" && e.actor === lord)).toHaveLength(1);
});

test("明忠 the revealed lord still loses cards for killing the other loyalist", () => {
  const { g, lord, loyal, rebel } = court();
  const shown = lethal(g, g.first, rebel);
  expect(shown.players[rebel].hand).toHaveLength(1);
  expect(shown.contest!.visible[lord]).toBe(true);
  expect(shown.players[lord].hand).toHaveLength(1);
  const next = lethal(shown, loyal, lord);
  expect(next.players[lord]).toMatchObject({ hand: [], equipment: {} });
  expect(next.events.filter(e => e.type === "penalty" && e.actor === lord)).toHaveLength(1);
});

test("双内 one spy wins alone and two surviving spies lose even if the rebels have died", () => {
  for (const remaining of [1, 2]) {
    const g = table(identity(8, true), 0);
    const spies = g.players.filter(p => p.role === "内奸").map(p => p.seat);
    const rebels = g.players.filter(p => p.role === "反贼").map(p => p.seat);
    dead(g, ...g.players.map(p => p.seat).filter(s => s !== g.first && !spies.slice(0, remaining).includes(s)));
    g.players[g.first].hp = 1;
    g.players[g.first].hand.push(take(g, "决斗"));
    g.players[spies[0]].hand.push(take(g, "杀"));
    const next = respond(play(g, "决斗", spies[0]), "杀");
    expect(next.result).toBe(remaining === 1 ? "内奸" : "反贼");
    expect(next.winners).toEqual(remaining === 1 ? [spies[0]] : rebels);
  }
});

test("谋攻 only the spy receives the opening report and two deaths reveal the lord", () => {
  const g = table(contest("stratagem")), c = g.contest!;
  const lord = c.leaders[0], spy = g.players.find(p => p.role === "内奸")!.seat;
  for (const p of g.players) {
    const v = perspective(g, p.seat);
    expect(v.players.filter(q => q.role).map(q => q.seat)).toEqual([p.seat]);
    expect(v.contest!.leaders).toEqual(p.seat === lord ? [lord] : []);
    expect(v.contest!.intel[c.disguise]).toBe(p.seat === spy ? "反贼" : "");
  }
  const rebels = g.players.filter(p => p.role === "反贼" && p.seat !== c.disguise);
  const first = lethal(g, rebels[0].seat, lord);
  expect(first.players[lord].hand).toHaveLength(0);
  expect(perspective(first, spy).players[lord].role).toBe(undefined);
  const second = lethal(first, rebels[1].seat, lord);
  expect(perspective(second, spy).players[lord].role).toBe("主公");
  expect(second.players[lord].hand).toHaveLength(1);
});

test("两军暗战 commanders are public, hidden teams stay private and losing both commanders can draw", () => {
  const g = table(contest("triad"));
  const [red, blue] = g.contest!.leaders;
  const v = perspective(g, red);
  expect(v.players.filter(p => p.team >= 0).map(p => p.seat)).toEqual([red, blue].sort());
  const first = lethal(g, blue);
  expect(first.result).toBe(null);
  const ambitious = g.players.filter(p => p.team === 2).map(p => p.seat);
  const redWin = lethal(lethal(first, ambitious[0]), ambitious[1]);
  expect(redWin.result).toBe(0);
  expect(redWin.winners).toEqual(g.players.filter(p => p.team === 0).map(p => p.seat));
  const draw = lethal(first, red);
  expect(draw.result).toBe("draw");
  expect(draw.winners).toEqual([]);
  let only = first;
  for (const p of first.players) if (p.life === "alive" && p.team !== 2 && p.seat !== red)
    only = lethal(only, p.seat);
  const wild = lethal(only, red);
  expect(wild.result).toBe(2);
  expect(wild.winners).toEqual(ambitious);
});

// These two tests record local differences for the mode audit.
test("谋攻 local 脱身 checks rage after damage, keeps it and leaves the role hidden", () => {
  const g = table(contest("stratagem")), target = g.contest!.disguise;
  const short = lethal(g, target);
  expect(short.players[target].life).toBe("dead");
  g.contest!.rage[target] = 1;
  const saved = lethal(g, target);
  const v = perspective(saved, g.contest!.leaders[0]);
  expect(v.players[target]).toMatchObject({ life: "alive", hp: 2, handSize: 3 });
  expect(v.players[target].role).toBe(undefined);
  expect(v.contest!.rage[target]).toBe(2);
  expect(v.events.some(e => e.type === "skill" && e.actor === target && e.name === "脱身")).toBe(true);
});

test("两军暗战 local opening gives four to all and offers a redraw only to the last two seats", () => {
  let g = createGame(contest("triad"), 53);
  while (g.draft) g = choose(g);
  expect(g.players.map(p => p.hand.length)).toEqual(Array(8).fill(4));
  for (const offset of [6, 7]) {
    expect(g.prompt).toMatchObject({ kind: "pick", actor: (g.first + offset) % 8, title: "置换起手牌" });
    g = choose(g, offset - 6);
  }
  expect(g.events.filter(e => e.type === "skill" && e.name === "换牌")).toHaveLength(1);
  expect(g.turn.seat).toBe(g.first);
});

async function launch(text?: string) {
  const storage: Record<string, string> = { [MEDIA_KEY]: "0000" };
  if (text != null) storage[SAVE_KEY] = text;
  const app = await open("../App.tsx", { clock: { time: 1 }, storage });
  await app.press("启动游戏");
  await app.waitFor("id:new");
  return app;
}

test("an unreadable 明忠 save survives cancellation, practice and leaving the draft", async () => {
  const text = JSON.stringify(oldCourt()), app = await launch(text);
  await app.press("id:new");
  expect(app.shows("id:keep")).toBe(true);
  expect(app.texts().some(t => t.includes("覆盖"))).toBe(true);
  await app.press("id:keep");
  expect(app.shows("id:resume")).toBe(false);
  expect(app.storage()[SAVE_KEY]).toBe(text);

  await app.press("id:trial");
  await app.press("id:menu");
  expect(app.texts().some(t => t.includes("旧版明忠"))).toBe(false);
  await app.press("id:exit");
  expect(app.texts().some(t => t.includes("旧版明忠"))).toBe(true);
  await app.press("id:new");
  await app.press("id:replace");
  await app.press("id:draft-back");
  expect(app.shows("id:resume")).toBe(false);
  expect(app.storage()[SAVE_KEY]).toBe(text);

  await app.press("id:new");
  await app.press("id:replace");
  expect(app.storage()[SAVE_KEY]).toBe(text);
  await app.press("id:general-0");
  await app.waitUntil(() => app.storage()[SAVE_KEY] !== text);
  const next = load(app.storage()[SAVE_KEY]);
  expect(next.state.draft).toBe(null);
  expect(next.state.scenario.id).toBe(identity(5).id);
  await app.press(app.shows("id:prompt-menu") ? "id:prompt-menu" : "id:menu");
  await app.press("id:exit");
  expect(app.shows("id:resume")).toBe(true);
  expect(app.texts().some(t => t.includes("旧版明忠"))).toBe(false);
});

test("a mismatched 剑阁 dictionary guards the slot without advertising a resumable game", async () => {
  const text = JSON.stringify({ version: 3, scenario: contest("fort").id, seed: 41, moves: [], rules: "obsolete" });
  expect(() => load(text)).toThrow("Different rule pack");
  const app = await launch(text);
  expect(app.shows("id:resume")).toBe(false);
  expect(app.texts().some(t => t.includes("旧版明忠"))).toBe(false);
  await app.press("id:new");
  expect(app.texts().some(t => t.includes("覆盖"))).toBe(true);
  await app.press("id:keep");
  expect(app.storage()[SAVE_KEY]).toBe(text);
});

test("a compatible old 明忠 save still resumes and upgrades only when continued", async () => {
  const old = oldCourt();
  old.moves.pop();
  const text = JSON.stringify(old), app = await launch(text);
  expect(app.shows("id:resume")).toBe(true);
  await app.press("id:new");
  await app.press("id:keep");
  expect(app.storage()[SAVE_KEY]).toBe(text);
  await app.press("id:resume");
  await app.waitUntil(() => app.storage()[SAVE_KEY] !== text);
  expect(load(app.storage()[SAVE_KEY]).state).toEqual(load(text).state);
});

test("an empty slot opens the draft without an overwrite prompt", async () => {
  const app = await launch();
  expect(app.shows("id:resume")).toBe(false);
  await app.press("id:new");
  expect(app.shows("id:draft-back")).toBe(true);
});

test("a storage read error makes no promise about an existing game and still checks before replacing", async () => {
  const app = await open("../App.tsx", {
    clock: { time: 1 },
    modules: { nsh: { "Storage.getItem": (key: string) => {
      if (key === SAVE_KEY) throw new Error("unavailable");
      return key === MEDIA_KEY ? "0000" : null;
    } } },
  });
  await app.press("启动游戏");
  await app.waitFor("id:new");
  expect(app.texts().some(t => t.includes("无法确认本机存档状态"))).toBe(true);
  expect(app.shows("id:resume")).toBe(false);
  await app.press("id:new");
  expect(app.shows("id:keep")).toBe(true);
});

test("a failed replacement write keeps the previous data and reports the in-memory match", async () => {
  const text = JSON.stringify(oldCourt());
  const app = await open("../App.tsx", {
    clock: { time: 61 },
    storage: { [SAVE_KEY]: text, [MEDIA_KEY]: "0000" },
    modules: { nsh: { "Storage.setItem": () => { throw new Error("unavailable"); } } },
  });
  await app.press("启动游戏");
  await app.press("id:group-1"); // Single duel, with a short deterministic bot game.
  await app.press("id:new");
  await app.press("id:replace");
  await app.press("id:general-0");
  await app.press(app.shows("id:prompt-menu") ? "id:prompt-menu" : "id:menu");
  await app.waitUntil(() => app.texts().some(t => t.includes("本机存档失败")));
  await app.press("id:exit");
  expect(app.shows("id:resume")).toBe(true);
  expect(app.texts().some(t => t.includes("本机存档失败"))).toBe(true);
  expect(app.storage()[SAVE_KEY]).toBe(text);

  await app.press("id:trial");
  await app.press("id:menu");
  expect(app.texts().some(t => t.includes("本机存档失败"))).toBe(false);
  await app.press("id:exit");
  expect(app.texts().some(t => t.includes("本机存档失败"))).toBe(true);
  await app.press("id:resume");
  await app.press("id:menu");
  await app.press("id:toggle-auto");
  await app.waitFor("id:finish");
  await app.press("id:finish");
  await app.waitFor("id:new");
  expect(app.shows("id:finish")).toBe(false);
  expect(app.storage()[SAVE_KEY]).toBe(text);
  expect(app.shows("id:resume")).toBe(false);
  expect(app.texts().some(t => t.includes("旧版明忠"))).toBe(true);
  await app.press("id:new");
  expect(app.shows("id:keep")).toBe(true);
});
