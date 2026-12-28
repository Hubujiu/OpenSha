import { open, expect, test } from "nsh/test";
import type { App } from "nsh/test";
import { chooseBotAction } from "./engine/bot.ts";
import { encode, submit } from "./engine/match.ts";
import { legalActions } from "./engine/rules.ts";
import { perspective } from "./engine/view.ts";
import { automatic, draftBots, load, SAVE_KEY, saveQueue, startTable } from "./ui/session.ts";

async function start(app: App) {
  await app.press("启动游戏");
  await app.waitFor("id:new");
  // Keep the deal deterministic even when the lobby animation advances the clock.
  app.clock!.setSystemTime(1);
  await app.press("id:new");
  await app.waitFor("id:general-0");
  await app.press("id:general-0");
  await app.waitFor("id:board");
}

for (const [width,height] of [[1280,720],[844,390],[390,844]]) {
  test("launch, select, attack, bot reaction and pause at " + width, async () => {
    const app = await open("./App.tsx", {width,height,clock:{time:1}});
    await start(app);
    expect(app.shows("id:card-42")).toBe(true);
    await app.press("id:card-42");
    await app.press("id:seat-1");
    await app.press("id:confirm");
    expect(app.shows("id:card-42")).toBe(false);
    await app.wait(700);
    await app.waitFor("id:pass");
    await app.press("id:log");
    await app.press("id:pile");
    expect(app.shows("id:discard-42")).toBe(true);
    await app.press("id:history");
    await app.press("id:close");
    await app.press("id:menu");
    await app.press("id:exit");
    await app.press("id:resume");
    expect(app.shows("id:board")).toBe(true);
    expect(app.shows("id:card-42")).toBe(false);
  });
}

test("play a converted card and inspect the round log", async () => {
  const app = await open("./App.tsx", {width:1200,height:690,clock:{time:1}});
  await start(app);
  await app.press("id:card-28");
  await app.press("id:variant");
  await app.press("id:variant-1");
  await app.press("id:seat-2");
  await app.press("id:confirm");
  expect(app.shows("id:card-28")).toBe(false);
  await app.press("id:log");
  expect(app.texts().some(t => t.includes("乐不思蜀"))).toBe(true);
  await app.press("id:close");
  expect(app.shows("id:board")).toBe(true);
});

test("mandatory discard cannot be skipped; hand and play resume after a cold start", async () => {
  const app = await open("./App.tsx", {width:930,height:560,clock:{time:1}});
  await start(app);
  await app.press("id:pass");
  expect(app.shows("id:pass")).toBe(false);
  await app.press("id:card-42");
  await app.press("id:confirm");
  await app.waitUntil(() => !!app.storage()[SAVE_KEY] && JSON.parse(app.storage()[SAVE_KEY]).moves.length === 7);
  const text = app.storage()[SAVE_KEY];
  expect(load(text).state.prompt).toMatchObject({kind:"discard",count:1});
  const next = await open("./App.tsx", {width:930,height:560,clock:{time:1},storage:{[SAVE_KEY]:text}});
  await next.press("启动游戏");
  await next.waitFor("id:resume");
  await next.press("id:resume");
  expect(next.shows("id:card-42")).toBe(false);
  await next.press("id:card-28");
  await next.press("id:confirm");
  await next.waitUntil(() => JSON.parse(next.storage()[SAVE_KEY]).moves.length >= 8);
  expect(load(next.storage()[SAVE_KEY]).state.turn.seat).toBe(1);
});

test("resume a human response from a seeded midgame", async () => {
  let m = startTable(1,0);
  m = draftBots(submit(m,legalActions(m.state)[0]));
  while (m.state.prompt && m.moves.length < 500) {
    const q = m.state.prompt;
    if (q.actor === 0 && q.kind === "evade") break;
    m = submit(m,chooseBotAction(perspective(m.state,q.actor)));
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


test("changing layout and backing out of a draft leaves the saved game intact", async () => {
  const app = await open("./App.tsx", {width:1080,height:680,clock:{time:1}});
  await start(app);
  await app.waitUntil(() => !!app.storage()[SAVE_KEY]);
  const previous = app.storage()[SAVE_KEY];
  await app.press("id:menu");
  await app.press("id:exit");
  await app.press("id:mode-5");
  await app.press("id:new");
  await app.press("id:keep");
  expect(app.shows("id:resume")).toBe(true);
  await app.press("id:new");
  await app.press("id:replace");
  await app.press("id:draft-back");
  expect(app.storage()[SAVE_KEY]).toBe(previous);
  await app.press("id:resume");
  expect(app.shows("id:seat-5")).toBe(false);
  expect(app.shows("id:card-42")).toBe(true);
});

test("a corrupt save stays intact until a confirmed eight-player replacement is dealt", async () => {
  const app = await open("./App.tsx", {width:1080,height:680,clock:{time:1},storage:{[SAVE_KEY]:"{"}});
  await app.press("启动游戏");
  await app.waitFor("id:new");
  expect(app.shows("id:resume")).toBe(false);
  expect(app.texts().some(s => s.includes("无法读取上局"))).toBe(true);
  await app.press("id:mode-5");
  await app.press("id:new");
  expect(app.shows("id:keep")).toBe(true);
  expect(app.storage()[SAVE_KEY]).toBe("{");
  await app.press("id:replace");
  expect(app.storage()[SAVE_KEY]).toBe("{");
  await app.press("id:general-0");
  await app.waitUntil(() => (app.storage()[SAVE_KEY]?.length ?? 0) > 10);
  const m = load(app.storage()[SAVE_KEY]);
  expect(m.state.players.filter(p => p.role === "内奸")).toHaveLength(2);
  expect(app.shows("id:seat-7")).toBe(true);
  expect(app.texts().some(s => s.includes("无法读取上局"))).toBe(false);
  const reopened = await open("./App.tsx", {width:1080,height:680,clock:{time:1},storage:app.storage()});
  await reopened.press("启动游戏");
  await reopened.waitFor("id:resume");
  await reopened.press("id:resume");
  expect(reopened.shows("id:seat-7")).toBe(true);
});

test("an open menu freezes the final bot turn, then victory clears the save", async () => {
  let last = startTable(0, 0), m = last;
  while (m.state.prompt && m.moves.length < 1500) { last = m; m = automatic(m); }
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
  expect(app.shows("id:new")).toBe(true);
  expect(app.shows("id:resume")).toBe(false);
});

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
  const first = startTable(1,0);
  const m = draftBots(submit(first,legalActions(first.state)[0]));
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
  const first=startTable(1,160);
  let m=draftBots(submit(first,legalActions(first.state)[0]));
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

test("the lobby keeps the selected mode and start action centred on rotation with a saved game",async()=>{
  const match=startTable(1,1);
  const text=encode(draftBots(submit(match,legalActions(match.state)[0])));
  const app=await open("./App.tsx",{width:1280,height:720,clock:{time:1},storage:{[SAVE_KEY]:text}});
  await app.press("启动游戏");
  await app.waitFor("id:resume");
  await app.press("id:group-5");
  await app.press("id:mode-32");
  for(const [width,height] of [[1280,720],[844,390],[390,844],[320,568],[568,320]]){
    await app.setViewport(width,height);
    for(const id of ["lobby","new","mode-detail"]){
      const box=app.layout("id:"+id)!;
      expect(Math.abs(box.x+box.width/2-width/2)<1).toBe(true);
      expect(box.clipped).toBe(false);
    }
    expect(app.accessibility("id:mode-32")?.selected).toBe(true);
    expect(app.layout("id:mode-31")!.y===app.layout("id:mode-32")!.y).toBe(width>height);
    expect(app.layout("id:home")!.y>=0).toBe(true);
    const begin=app.layout("id:new")!;
    expect(begin.y+begin.height<=height).toBe(true);
  }
  await app.press("id:new");
  await app.press("id:keep");
  expect(app.storage()[SAVE_KEY]).toBe(text);
});
