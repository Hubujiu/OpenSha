// Reprint the opening from the unlettered paintings and individual ink plates.
import { lettering, plates } from "./plates.mjs";

const { master, print } = plates("opening");
for (const name of ["river", "river-square", "river-tall"]) {
  await print(name, master(name), { quality: 92 });
}
await print("calligraphy", master("calligraphy").resize(432), { quality: 92, alphaQuality: 100 });
await print("cinnabar", master("cinnabar").trim({ threshold: 2 }).resize(960), { quality: 92 });

const paper = "#fff6df";
await print("launch", lettering(640, 144, glyph => {
  [..."启动游戏"].forEach((c, i) => glyph(c, 80 + i * 160, 72, 136, paper));
}), { lossless: true });
await print("seal", lettering(128, 224, (glyph, ctx) => {
  ctx.fillStyle = "#ae3929";
  ctx.beginPath();
  ctx.moveTo(6, 6);
  ctx.quadraticCurveTo(51, 2, 121, 5);
  ctx.quadraticCurveTo(124, 110, 122, 218);
  ctx.quadraticCurveTo(74, 222, 5, 218);
  ctx.quadraticCurveTo(2, 74, 6, 6);
  ctx.fill();
  ctx.strokeStyle = paper;
  ctx.lineWidth = 3;
  ctx.strokeRect(12, 12, 104, 200);
  glyph("三", 64, 62, 104, paper);
  glyph("国", 64, 155, 110, paper);
}), { lossless: true });
for (const [name, char] of [["sound", "声"], ["music", "乐"]]) {
  await print(name, lettering(144, 144, glyph => glyph(char, 72, 70, 96, "#293951")), { lossless: true });
}
