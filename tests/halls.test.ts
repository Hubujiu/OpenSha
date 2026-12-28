import { expect, open, test, type App } from "nsh/test";
import { classic, halls, roomIndex } from "../ui/halls.ts";
import { automatic, layouts, load, SAVE_KEY, serialize, startTable } from "../ui/session.ts";

const entry = "../App.tsx";
const options = { width: 1200, height: 720, clock: { time: 1 } };

async function launch(app: App) {
  await app.press("启动游戏");
  await app.waitFor("id:classic");
}

test("the hall menus are an allowlist even when the engine ships additional scenarios", async () => {
  expect(classic.map(key => halls[key].name)).toEqual(["身份场", "国战场", "自由场", "至尊场"]);
  const pages = [...classic, "landlord"] as const;
  expect(pages.map(key => halls[key].rooms.map(r => r.name))).toEqual([
    ["5人标准", "5人军争", "8人军争", "3V3", "武将试炼"],
    ["国战标准", "国战进阶"],
    ["团战2V2", "团战3V3", "军争自由", "国战自由"],
    ["1V1至尊", "统率三军·元狩", "国战至尊", "军争至尊"],
    ["普通场", "至尊场", "时光场", "奇技场", "克隆场"],
  ]);
  const app = await open(entry, options);
  await launch(app);
  expect(app.shows("id:trial")).toBe(false);
  expect(app.shows("id:new")).toBe(false);
  await app.press("经典场");
  for (const key of pages) {
    if (key === "landlord") {
      await app.press("id:hall-back");
      await app.press("斗地主");
      expect(app.shows("id:hall-identity")).toBe(false);
    } else await app.press("id:hall-" + key);
    const { rooms } = halls[key];
    for (const [i, layout] of layouts.entries()) {
      expect(app.shows("id:mode-" + i)).toBe(rooms.some(room => room.scenario === layout.id));
    }
    for (const room of rooms) {
      const locked = roomIndex(room, layouts) === -1;
      await app.press("label:" + room.name);
      expect(app.accessibility("label:" + room.name)?.selected).toBe(true);
      expect(app.accessibility("id:new")?.disabled).toBe(locked);
      if (locked) {
        expect(app.texts().some(t => t.includes("暂未开放"))).toBe(true);
        await expect(app.press("开战")).rejects.toMatchObject({ code: "ERR_NSH_TEST_DISABLED" });
        expect(app.shows("id:general-0")).toBe(false);
      }
    }
  }
  expect(app.storage()[SAVE_KEY]).toBe(undefined);
});

test("room selection survives rules, the generals album and draft cancellation", async () => {
  const app = await open(entry, options);
  await launch(app);
  await app.press("图鉴");
  await app.press("id:gallery-exit");
  await app.press("经典场");
  expect(app.accessibility("label:5人军争")?.selected).toBe(true);
  await app.press("8人军争");
  await app.press("id:rules");
  expect(app.shows("id:new")).toBe(false);
  await app.press("id:close-rules");
  await app.press("将池");
  expect(app.shows("id:gallery-name")).toBe(true);
  await app.press("id:gallery-exit");
  await app.press("开战");
  await app.press("id:draft-back");
  expect(app.accessibility("label:8人军争")?.selected).toBe(true);
  await app.press("id:hall-back");
  await app.press("id:home");
  expect(app.shows("id:title-start")).toBe(true);
});

test("a hidden double-spy save remains playable without adding a new-game button for it", async () => {
  let m = startTable(5, 1);
  while (m.state.draft) m = automatic(m);
  const text = serialize(m);
  const app = await open(entry, { ...options, storage: { [SAVE_KEY]: text } });
  await launch(app);
  await app.press("经典场");
  expect(app.shows("id:mode-5")).toBe(false);
  await app.press("开战");
  await app.press("id:keep");
  expect(app.storage()[SAVE_KEY]).toBe(text);
  await app.press("id:resume");
  expect(app.shows("id:seat-7")).toBe(true);
  expect(load(app.storage()[SAVE_KEY]).state.players.filter(p => p.role === "内奸")).toHaveLength(2);
});

for (const key of [...classic, "landlord"] as const) {
  for (const room of halls[key].rooms) {
    if (roomIndex(room, layouts) < 0) continue;
    test("the selected scenario reaches the board and saves · " + halls[key].name + " · " + room.name, async () => {
      const app = await open(entry, options);
      await launch(app);
      await app.press(key === "landlord" ? "斗地主" : "经典场");
      if (key !== "landlord") await app.press("id:hall-" + key);
      await app.press("label:" + room.name);
      await app.press("开战");
      for (let draft = 0; draft < 10 && app.shows("id:general-0"); draft++) {
        await app.press("id:general-0");
      }
      await app.waitFor("id:board");
      await app.waitUntil(() => !!app.storage()[SAVE_KEY]);
      expect(load(app.storage()[SAVE_KEY]).state.scenario.id).toBe(room.scenario);
      // Some scenarios ask for a starting-hand exchange before the first turn.
      await app.press(app.shows("id:prompt-menu") ? "id:prompt-menu" : "id:menu");
      await app.press("id:exit");
      expect(app.accessibility("label:" + room.name)?.selected).toBe(true);
      await app.press("id:resume");
      expect(app.shows("id:board")).toBe(true);
    });
  }
}

for (const [width, height] of [[1280, 562], [768, 768], [844, 390], [390, 844], [320, 568]]) {
  test("the emblem sits between the entrances and controls stay inside safe bounds at " + width, async () => {
    const safeArea = width > height ? { left: 48, right: 48, top: 0, bottom: 21 }
      : { left: 0, right: 0, top: 47, bottom: 34 };
    const app = await open(entry, { width, height, safeArea, clock: { time: 1 } });
    function bounds(id: string) {
      const rect = app.layout("id:" + id)!;
      expect(rect.clipped || rect.hidden).toBe(false);
      expect(rect.x >= safeArea.left && rect.x + rect.width <= width - safeArea.right + 1).toBe(true);
      expect(rect.y >= safeArea.top && rect.y + rect.height <= height - safeArea.bottom + 1).toBe(true);
      return rect;
    }
    await launch(app);
    const left = bounds("classic"), right = bounds("landlord"), badge = bounds("emblem");
    expect(left.x + left.width < badge.x + badge.width / 2).toBe(true);
    expect(badge.x + badge.width / 2 < right.x).toBe(true);
    expect(Math.abs(left.y - right.y) < 1).toBe(true);
    await app.press("经典场");
    for (const id of ["new", "hall-back", "rules", "generals", "hall-supreme", "mode-1", "locked-4"]) bounds(id);
    expect(bounds("mode-1").x < bounds("new").x).toBe(true);
    expect(bounds("hall-sheet").y + bounds("hall-sheet").height < bounds("hall-identity").y).toBe(true);
    await app.press("id:hall-back");
    await app.press("斗地主");
    for (const id of ["new", "hall-back", "generals", "locked-4"]) bounds(id);
  });
}
