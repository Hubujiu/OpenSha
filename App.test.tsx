import { productHeroes } from "./standard/product-heroes.ts";
import {yieldBetweenActions} from "./tests/yield.ts";
import { open, expect, test } from "nsh/test";
import type { App } from "nsh/test";
import { chooseBotAction } from "./engine/bot.ts";
import { encode, submit } from "./engine/match.ts";
import { legalActions } from "./engine/rules.ts";
import { perspective } from "./engine/view.ts";
import { automatic, draftBots, load, SAVE_KEY, saveQueue, startChosenProductTable, startProductTable } from "./ui/session.ts";

async function start(app: App) {
  await app.press("启动游戏");
  await app.waitFor("id:new");
  await app.press("id:new");
  await app.waitFor("id:general-0");
  await app.press("id:general-0");
  await app.waitFor("id:board");
}

for (const [width,height] of [[1280,720],[844,390],[390,844]]) {
  test("launch, select, attack, bot reaction and pause at " + width, async () => {
    const app = await open("./App.tsx", {width,height,clock:{time:1}});
    await start(app);
    expect(app.shows("id:card-3")).toBe(true);
    await app.press("id:card-3");
    await app.press("id:seat-1");
    await app.press("id:confirm");
    expect(app.shows("id:card-3")).toBe(false);
    await app.wait(700);
    await app.waitFor("id:pass");
    await app.press("id:log");
    await app.press("id:pile");
    expect(app.shows("id:discard-3")).toBe(true);
    await app.press("id:history");
    await app.press("id:close");
    await app.press("id:menu");
    await app.press("id:exit");
    await app.press("id:resume");
    expect(app.shows("id:board")).toBe(true);
    expect(app.shows("id:card-3")).toBe(false);
  });
}

test("play a converted card and inspect the round log", async () => {
  const app = await open("./App.tsx", {width:1200,height:690,clock:{time:1}});
  await start(app);
  await app.press("id:card-140");
  await app.press("id:variant");
  await app.press("id:variant-1");
  await app.press("id:seat-2");
  await app.press("id:confirm");
  expect(app.shows("id:card-140")).toBe(false);
  await app.press("id:choice-0");
  await app.press("id:log");
  expect(app.texts().some(t => t.includes("过河拆桥"))).toBe(true);
  await app.press("id:close");
  expect(app.shows("id:board")).toBe(true);
});

test("mandatory discard cannot be skipped; hand and play resume after a cold start", async () => {
  const app = await open("./App.tsx", {width:930,height:560,clock:{time:7}});
  await start(app);
  await app.press("id:pass");
  expect(app.shows("id:pass")).toBe(false);
  await app.press("id:card-161");
  await app.press("id:confirm");
  await app.waitUntil(() => !!app.storage()[SAVE_KEY] && JSON.parse(app.storage()[SAVE_KEY]).moves.length === 7);
  const text = app.storage()[SAVE_KEY];
  expect(load(text).state.prompt).toMatchObject({kind:"discard",count:1});
  const next = await open("./App.tsx", {width:930,height:560,clock:{time:7},storage:{[SAVE_KEY]:text}});
  await next.press("启动游戏");
  await next.waitFor("id:resume");
  await next.press("id:resume");
  expect(next.shows("id:card-161")).toBe(false);
  await next.press("id:card-77");
  await next.press("id:confirm");
  await next.waitUntil(() => JSON.parse(next.storage()[SAVE_KEY]).moves.length >= 8);
  expect(load(next.storage()[SAVE_KEY]).state.turn.seat).toBe(1);
});

test("resume a human response from a seeded midgame", async () => {
  let m = startProductTable(0);
  m = draftBots(submit(m,legalActions(m.state)[0]));
  while (m.state.prompt && m.moves.length < 500) {
    const q = m.state.prompt;
    if (q.actor === 0 && q.kind === "evade" && legalActions(m.state).some(a=>a.type==="respond")) break;
    m = submit(m,chooseBotAction(perspective(m.state,q.actor)));
    if (m.moves.length % 12 === 0) await yieldBetweenActions();
  }
  const reply = legalActions(m.state).find(a => a.type === "respond");
  if (reply?.type !== "respond") throw new Error("response seed changed");
  const app = await open("./App.tsx",{width:1100,height:650,clock:{time:1},storage:{[SAVE_KEY]:encode(m)}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.press("id:card-"+reply.card);
  await app.press("id:confirm");
  await app.waitUntil(() => JSON.parse(app.storage()[SAVE_KEY]).moves.length > m.moves.length);
  expect(app.shows("id:card-"+reply.card)).toBe(false);
});


test("backing out of a five-player draft leaves the saved game intact", async () => {
  const app = await open("./App.tsx", {width:1080,height:680,clock:{time:1}});
  await start(app);
  await app.waitUntil(() => !!app.storage()[SAVE_KEY]);
  const previous = app.storage()[SAVE_KEY];
  await app.press("id:menu");
  await app.press("id:exit");
  await app.press("id:new");
  await app.press("id:keep");
  expect(app.shows("id:resume")).toBe(true);
  await app.press("id:new");
  await app.press("id:replace");
  await app.press("id:draft-back");
  expect(app.storage()[SAVE_KEY]).toBe(previous);
  await app.press("id:resume");
  expect(app.shows("id:seat-5")).toBe(false);
  expect(app.shows("id:card-3")).toBe(true);
});

for (const kind of ["corrupt", "v3"]) test("a " + kind + " save in the current slot stays intact until a confirmed five-player replacement is dealt", async () => {
  const text = kind === "corrupt" ? "{" : JSON.stringify({
    ...JSON.parse(encode(startChosenProductTable("msgs-351-classic",3))), version:3,
  });
  const app = await open("./App.tsx", {width:1080,height:680,clock:{time:1},storage:{[SAVE_KEY]:text}});
  await app.press("启动游戏");
  await app.waitFor("id:new");
  expect(app.shows("id:resume")).toBe(false);
  expect(app.texts().some(s => s.includes("无法读取上局"))).toBe(true);
  await app.press("id:new");
  expect(app.shows("id:keep")).toBe(true);
  expect(app.storage()[SAVE_KEY]).toBe(text);
  await app.press("id:keep");
  expect(app.storage()[SAVE_KEY]).toBe(text);
  expect(app.shows("id:resume")).toBe(false);
  await app.press("id:new");
  await app.press("id:replace");
  expect(app.storage()[SAVE_KEY]).toBe(text);
  await app.press("id:general-0");
  await app.waitUntil(() => !!app.storage()[SAVE_KEY] && app.storage()[SAVE_KEY] !== text);
  const m = load(app.storage()[SAVE_KEY]);
  expect(m.state.players).toHaveLength(5);
  expect(m.state.players.filter(p => p.role === "内奸")).toHaveLength(1);
  expect(app.shows("id:seat-4")).toBe(true);
  expect(app.shows("id:seat-5")).toBe(false);
  expect(app.texts().some(s => s.includes("无法读取上局"))).toBe(false);
  const reopened = await open("./App.tsx", {width:1080,height:680,clock:{time:1},storage:app.storage()});
  await reopened.press("启动游戏");
  await reopened.waitFor("id:resume");
  await reopened.press("id:resume");
  expect(reopened.shows("id:seat-4")).toBe(true);
  expect(reopened.shows("id:seat-5")).toBe(false);
});

test("an open menu freezes the final bot turn, then victory clears the save", async () => {
  let last = startProductTable(0), m = last;
  while (m.state.prompt && m.moves.length < 1500) {
    last = m; m = automatic(m);
    if (m.moves.length % 12 === 0) await yieldBetweenActions();
  }
  expect(m.state.result).not.toBeNull();
  expect(last.state.prompt?.actor).not.toBe(0);
  const text = encode(last);
  const app = await open("./App.tsx",{width:1080,height:680,clock:{time:1},storage:{[SAVE_KEY]:text}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.press("id:menu");
  await app.wait(900);
  expect(app.storage()[SAVE_KEY]).toBe(text);
  expect(app.shows("id:finish")).toBe(false);
  await app.press("id:close");
  await app.wait(900);
  await app.waitFor("id:finish");
  await app.waitUntil(() => !app.storage()[SAVE_KEY]);
  expect(app.texts().some(t => t.includes(m.state.result + "获胜"))).toBe(true);
  await app.press("id:review");
  await app.press("id:close");
  await app.press("id:finish");
  await app.waitFor("id:new");
  expect(app.shows("id:new")).toBe(true);
  expect(app.shows("id:resume")).toBe(false);
});

// Keep the 30 s simulated finish limit. Software-rendered browsers need
// additional wall time for two cold starts and painting every turn.
test("a five-player game completes after a human move, cold resume and AI turns", async () => {
  const options = {width:930,height:560,clock:{time:1}};
  const app = await open("./App.tsx",options);
  await app.press("启动游戏");
  await app.waitFor("id:new");
  for (const id of ["group-0","group-1","mode-0","mode-5","trial"])
    expect(app.shows("id:"+id)).toBe(false);
  await app.press("id:new");
  await app.waitFor("id:general-0");
  await app.press("id:general-0");
  await app.waitFor("id:board");
  await app.waitUntil(() => !!app.storage()[SAVE_KEY]);
  const opening = load(app.storage()[SAVE_KEY]);
  expect(opening.state.scenario.identity!.generals).toHaveLength(productHeroes.length);
  expect(["主公","忠臣","反贼","内奸"].map(role =>
    opening.state.players.filter(p => p.role === role).length)).toEqual([1,1,2,1]);

  await app.press("id:card-3");
  await app.press("id:seat-1");
  await app.press("id:confirm");
  await app.waitFor("id:pass");
  await app.press("id:menu");
  await app.waitUntil(() => load(app.storage()[SAVE_KEY]).moves.length > opening.moves.length);
  const text = app.storage()[SAVE_KEY];
  const saved = load(text);
  expect(saved.state.prompt).toMatchObject({kind:"play",actor:0});
  expect(saved.state.players[0].hand.includes(3)).toBe(false);
  let finished = saved;
  while (finished.state.prompt && finished.moves.length < 1500) {
    finished = automatic(finished);
    if (finished.moves.length % 12 === 0) await yieldBetweenActions();
  }
  expect(finished.state.result).not.toBeNull();

  const resumed = await open("./App.tsx",{...options,storage:{[SAVE_KEY]:text}});
  await resumed.press("启动游戏");
  await resumed.waitFor("id:resume");
  await resumed.press("id:resume");
  await resumed.waitFor("id:board");
  expect(load(resumed.storage()[SAVE_KEY]).state).toEqual(saved.state);
  expect(resumed.shows("id:card-3")).toBe(false);
  await resumed.press("id:auto");
  await resumed.waitFor("id:finish",{timeout:30000});
  await resumed.waitUntil(() => !resumed.storage()[SAVE_KEY]);
  expect(resumed.texts().some(t => t.includes(finished.state.result + "获胜"))).toBe(true);
  await resumed.press("id:finish");
  await resumed.waitFor("id:new");
  expect(resumed.shows("id:finish")).toBe(false);
  expect(resumed.shows("id:resume")).toBe(false);
},240000);

test("asynchronous storage writes cannot resurrect an older turn after game over", async () => {
  const history: (string | null)[] = [];
  const messages: string[] = [];
  let release = () => {};
  const queue = saveQueue(async s => {
    if (s === "first") await new Promise<void>(resolve => { release = resolve; });
    if (s === "fail") throw new Error("disk full");
    history.push(s);
  }, s => messages.push(s));
  const writing = queue("first");
  await queue("second");
  await queue(null);
  release();
  await writing;
  expect(history).toEqual(["first",null]);
  await queue("fail");
  expect(messages.at(-1)).toContain("存档失败");
  await queue("new");
  expect(messages.at(-1)).toBe("");
});


test("active skill cost and draw survive a phone-sized save and resume", async () => {
  const m = startChosenProductTable("msgs-1536-classic",0);
  const me = m.state.players[0];
  const app = await open("./App.tsx",{width:390,height:844,clock:{time:1},storage:{[SAVE_KEY]:encode(m)}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  await app.press("id:seat-0");
  expect(app.texts().some(t => t.includes("失去一点体力"))).toBe(true);
  await app.press("id:close");
  await app.press("id:skill-苦肉");
  await app.press("id:choice-0");
  await app.waitUntil(() => JSON.parse(app.storage()[SAVE_KEY]).moves.length === m.moves.length + 2);
  const updated=load(app.storage()[SAVE_KEY]).state.players[0];
  expect(updated.hp).toBe(me.hp-1);
  expect(updated.hand.length).toBe(me.hand.length+2);
  await app.press("id:menu");
  await app.press("id:exit");
  await app.press("id:resume");
  expect(app.shows("id:card-"+updated.hand[6])).toBe(true);
});

test("an interrupted 观星 arrangement restores the same remaining choices and order", async () => {
  let m=startChosenProductTable("msgs-359-classic",160);
  m=submit(m,legalActions(m.state)[0]);
  m=submit(m,legalActions(m.state)[1]);
  const top=m.state.resolving.slice(1,3);
  const app=await open("./App.tsx",{width:1150,height:700,clock:{time:1},storage:{[SAVE_KEY]:encode(m)}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:resume");
  expect(app.texts().some(s=>s.includes("观星"))).toBe(true);
  for(let i=0;i<4;i++) await app.press("id:choice-0");
  await app.waitUntil(() => JSON.parse(app.storage()[SAVE_KEY]).moves.length === m.moves.length+4);
  const state=load(app.storage()[SAVE_KEY]).state;
  expect(state.prompt).toMatchObject({kind:"play",actor:0});
  expect(state.players[0].hand.slice(-2)).toEqual(top);
  expect(state.resolving).toHaveLength(0);
});

test("taking control back stops all pending auto actions", async () => {
  const app=await open("./App.tsx",{width:1120,height:680,clock:{time:1}});
  await start(app);
  await app.press("id:auto");
  await app.press("id:auto");
  await app.wait(800);
  await app.waitUntil(()=>!!app.storage()[SAVE_KEY]);
  expect(load(app.storage()[SAVE_KEY]).moves.length).toBe(5);
  expect(app.shows("id:pass")).toBe(true);
});
