// Reprint the opening from the unlettered paintings and individual ink plates.
import "./fonts.mjs";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import sharp from "sharp";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";

const root = new URL("../../", import.meta.url);
const masters = new URL("style-review/masters/opening/", root);
const out = new URL("art/ui/opening/", root);
const check = process.argv.includes("--check");
if (!check) mkdirSync(out, { recursive: true });
const font = JSON.parse(readFileSync(new URL("./fonts.json", import.meta.url), "utf8"))
  .find(f => f.alias === "brush");
assert.ok(GlobalFonts.registerFromPath(fileURLToPath(new URL(".nsh/art-tools/" + font.file, root)), "brush"));

async function print(name, source, options) {
  const bytes = await source.webp({ effort: 6, smartSubsample: true, ...options }).toBuffer();
  const target = new URL(name + ".webp", out);
  if (check) assert.ok(bytes.equals(readFileSync(target)), "Reprint " + name);
  else writeFileSync(target, bytes);
  console.log(name, bytes.length);
}

const master = name => sharp(fileURLToPath(new URL(name + ".png", masters)));
for (const name of ["river", "river-square", "river-tall"]) {
  await print(name, master(name), { quality: 92 });
}
await print("calligraphy", master("calligraphy").resize(432), { quality: 92, alphaQuality: 100 });
await print("cinnabar", master("cinnabar").trim({ threshold: 2 }).resize(960), { quality: 92 });

// Center the visible ink, independent of the font's advances and baseline.
function lettering(width, height, draw) {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext("2d");
  function glyph(char, x, y, size, color) {
    ctx.font = size + "px brush";
    const m = ctx.measureText(char);
    ctx.fillStyle = color;
    ctx.fillText(char, x + (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2,
      y + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  }
  draw(glyph, ctx);
  return sharp(canvas.toBuffer("image/png"));
}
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
