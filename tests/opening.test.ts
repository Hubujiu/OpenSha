import { expect, open, test } from "nsh/test";
import { MEDIA_KEY } from "../ui/media.ts";

const entry = "../App.tsx";

for (const [width, height] of [[390, 844], [768, 768], [844, 390]]) {
  test("opening stays inside the safe area at " + width + "x" + height, async () => {
    const safeArea = width > height
      ? { left: 48, right: 48, top: 0, bottom: 21 }
      : { left: 0, right: 0, top: 47, bottom: 34 };
    const app = await open(entry, { width, height, safeArea });
    const title = app.layout("label:江山弈")!;
    const launch = app.layout("label:启动游戏")!;
    const sound = app.layout("id:title-mute")!;
    for (const box of [title, launch, sound]) {
      expect(box.clipped || box.hidden).toBe(false);
      expect(box.x >= safeArea.left && box.x + box.width <= width - safeArea.right).toBe(true);
      expect(box.y >= safeArea.top && box.y + box.height <= height - safeArea.bottom).toBe(true);
    }
    expect(Math.min(launch.height, sound.width, sound.height) >= 44).toBe(true);
    expect(sound.y + sound.height < title.y && title.y + title.height < launch.y).toBe(true);
    await app.press("启动游戏");
    await app.waitFor("id:classic");
    await app.press("id:home");
    await app.waitFor("id:title-start");
  });
}

test("the sound seal reads a muted preference and keeps the changed setting", async () => {
  const app = await open(entry, { storage: { [MEDIA_KEY]: "01" } });
  await app.waitFor("label:静音");
  expect(app.accessibility("id:title-mute")).toMatchObject({ role: "switch", checked: "false" });
  await app.press("id:title-mute");
  await app.waitUntil(() => app.storage()[MEDIA_KEY]?.startsWith("11") === true);
  await app.press("启动游戏");
  await app.waitFor("id:home");
  await app.press("id:home");
  expect(app.accessibility("id:title-mute")).toMatchObject({ label: "声音开", checked: "true" });
});
