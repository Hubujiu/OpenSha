import "./fonts.mjs";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import sharp from "sharp";
import { createCanvas, GlobalFonts } from "@napi-rs/canvas";

const root = new URL("../../", import.meta.url);
const check = process.argv.includes("--check");
const font = JSON.parse(readFileSync(new URL("./fonts.json", import.meta.url), "utf8"))
  .find(f => f.alias === "brush");
assert.ok(GlobalFonts.registerFromPath(fileURLToPath(new URL(".nsh/art-tools/" + font.file, root)), "brush"));

export function plates(folder) {
  const masters = new URL("style-review/masters/" + folder + "/", root);
  const out = new URL("art/ui/" + folder + "/", root);
  if (!check) mkdirSync(out, { recursive: true });
  async function print(name, source, options) {
    const bytes = await source.webp({ effort: 6, smartSubsample: true, ...options }).toBuffer();
    const target = new URL(name + ".webp", out);
    if (check) assert.ok(bytes.equals(readFileSync(target)), "Reprint " + name);
    else writeFileSync(target, bytes);
    console.log(name, bytes.length);
  }

  const master = name => sharp(fileURLToPath(new URL(name + ".png", masters)));
  return { master, print };
}

// Center the visible ink, independent of the font's advances and baseline.
export function lettering(width, height, draw) {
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
