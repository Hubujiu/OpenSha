import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import {test} from "node:test";
import {fileURLToPath} from "node:url";
import sharp from "sharp";
import {crc32, deflateSync} from "node:zlib";
import {measurePng, measureRgba} from "./index.mjs";

function raster(width, height, ...points) {
  const data = Buffer.alloc(width * height * 4);
  for (const [x, y, alpha = 255] of points) data.set([127, 128, 255, alpha], (y * width + x) * 4);
  return data;
}

function image(data, width, height) {
  return sharp(data, {raw: {width, height, channels: 4}});
}

const sample = raster(100, 200, [0, 0, 127], [3, 6, 128], [96, 193]);
const sides = ["left", "top", "right", "bottom"];

test("3% passes on each axis, including alpha 128 and excluding 127", async () => {
  const original = Buffer.from(sample);
  const result = measureRgba(sample, 100, 200);
  assert.deepEqual(result, {
    status: "pass", width: 100, height: 200,
    margins: {
      left: {pixels: 3, ratio: 0.03}, top: {pixels: 6, ratio: 0.03},
      right: {pixels: 3, ratio: 0.03}, bottom: {pixels: 6, ratio: 0.03},
    },
    narrowest: sides, touching: [],
    cornerAlpha: {topLeft: 127, topRight: 0, bottomLeft: 0, bottomRight: 0},
  });
  for (const source of [image(sample, 100, 200), image(sample, 100, 200).toColourspace("b-w")]) {
    assert.deepEqual(await measurePng(await source.png().toBuffer()), result);
  }
  assert.deepEqual(measureRgba(sample, 100, 200, {alphaThreshold: 127}).touching, ["left", "top"]);
  assert.deepEqual(sample, original);
});

test("faint corner pixels are reported in reading order, independently of the subject", () => {
  const data = raster(4, 7, [0, 0, 1], [3, 0, 2], [0, 6, 3], [3, 6, 4]);
  const result = measureRgba(new Uint8ClampedArray(data), 4, 7);
  assert.equal(result.status, "below-threshold");
  assert.deepEqual(result.cornerAlpha, {topLeft: 1, topRight: 2, bottomLeft: 3, bottomRight: 4});
});

test("one pixel short fails and the narrowest margin follows the unrounded ratio", () => {
  const data = raster(100, 200, [3, 5], [96, 193]);
  const result = measureRgba(data, 100, 200);
  assert.equal(result.status, "tight");
  assert.deepEqual(result.narrowest, ["top"]);
  assert.deepEqual(result.margins.top, {pixels: 5, ratio: 0.025});
  assert.deepEqual(result.touching, []);
  const almost = measureRgba(raster(1001, 3, [30, 1]), 1001, 3);
  assert.equal(almost.status, "tight");
  assert.equal(almost.margins.left.ratio, 30 / 1001);
});

test("a single pixel can touch each edge, or several at once", () => {
  const points = [[0, 2], [2, 0], [4, 2], [2, 4]];
  for (const [i, side] of sides.entries()) {
    const result = measureRgba(raster(5, 5, points[i]), 5, 5);
    assert.equal(result.status, "touching");
    assert.deepEqual(result.touching, [side]);
    assert.deepEqual(result.narrowest, [side]);
    assert.deepEqual(result.margins[side], {pixels: 0, ratio: 0});
  }
  assert.deepEqual(measureRgba(raster(1, 1, [0, 0]), 1, 1).touching, sides);
});

test("empty, faint, RGB, non-PNG and corrupt files have distinct results without invented margins", async () => {
  const empty = image(raster(5, 5), 5, 5);
  const faint = image(raster(5, 5, [2, 2, 127]), 5, 5);
  const rgb = await empty.clone().removeAlpha().png().toBuffer();
  for (const [buffer, status] of [
    [await empty.png().toBuffer(), "transparent"],
    [await faint.png().toBuffer(), "below-threshold"],
    [rgb, "no-alpha"],
    [await empty.jpeg().toBuffer(), "not-png"],
    [rgb.subarray(0, Math.floor(rgb.length / 2)), "decode-error"],
    [Buffer.from("invalid"), "decode-error"],
  ]) {
    const result = await measurePng(buffer);
    assert.equal(result.status, status);
    assert.equal(result.margins, null);
    assert.deepEqual(result.narrowest, []);
    assert.deepEqual(result.touching, []);
    if (status === "decode-error") assert.ok(result.error);
  }
});

test("invalid RGBA dimensions, byte layout and alpha options are rejected", async () => {
  assert.throws(() => measureRgba(sample, 200, 200), TypeError);
  assert.throws(() => measureRgba(Buffer.alloc(0), 0, 0), TypeError);
  assert.throws(() => measureRgba(new Float32Array(4), 1, 1), TypeError);
  await assert.rejects(measurePng(undefined), TypeError);
  for (const alphaThreshold of [0, 256, 1.5, NaN, "128"]) {
    assert.throws(() => measureRgba(sample, 100, 200, {alphaThreshold}), RangeError);
    await assert.rejects(measurePng(Buffer.alloc(0), {alphaThreshold}), RangeError);
  }
});

const cli = fileURLToPath(new URL("index.mjs", import.meta.url));
function run(cwd, ...args) {
  const result = spawnSync(process.execPath, [cli, ...args], {cwd, encoding: "utf8", windowsHide: true});
  assert.ifError(result.error);
  return result;
}

test("CLI help and usage errors", () => {
  const help = run(".", "--help");
  assert.equal(help.status, 0);
  assert.match(help.stdout, /--json/);
  for (const args of [[], ["--bad"], ["--alpha", "0", "a.png"], ["--alpha", "128.5", "a.png"]]) {
    const result = run(".", ...args);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /用法/);
  }
});

test("CLI checks every file in input order, accepts -- and preserves PNG bytes", async t => {
  const root = fileURLToPath(new URL("../../../.nsh/portrait-margins/", import.meta.url));
  mkdirSync(root, {recursive: true});
  const cwd = mkdtempSync(join(root, "test-"));
  t.after(() => rmSync(cwd, {recursive: true, force: true}));
  const file = "-透明 立绘.png";
  const png = await image(sample, 100, 200).png().toBuffer();
  writeFileSync(join(cwd, file), png);
  writeFileSync(join(cwd, "tight.png"), await image(raster(1001, 3, [30, 1]), 1001, 3).png().toBuffer());
  const table = run(cwd, "--", file);
  assert.equal(table.status, 0);
  assert.match(table.stdout, /128\/255.*3%/);
  assert.match(table.stdout, /pass.*3px 3\.00%.*6px 3\.00%.*left,top,right,bottom.*-透明 立绘\.png/);
  assert.match(run(cwd, "tight.png").stdout, /tight.*30px <3%/);

  const batch = run(cwd, "--json", "--", "missing.png", "tight.png", file);
  assert.equal(batch.status, 1);
  assert.equal(batch.stderr, "");
  const {alphaThreshold, minimumRatio, results} = JSON.parse(batch.stdout);
  assert.equal(alphaThreshold, 128);
  assert.equal(minimumRatio, 0.03);
  assert.deepEqual(results.map(r => r.file), ["missing.png", "tight.png", file]);
  assert.deepEqual(results.map(r => r.status), ["decode-error", "tight", "pass"]);
  assert.equal(results[1].margins.left.ratio, 30 / 1001);
  const alternate = run(cwd, "--alpha", "127", "--json", "--", file);
  assert.equal(alternate.status, 1);
  assert.deepEqual(JSON.parse(alternate.stdout).results[0].touching, ["left", "top"]);
  assert.deepEqual(readFileSync(join(cwd, file)), png);
});

test("16-bit gray and RGB distinguish faint alpha from transparency before normalization", async () => {
  const u32 = n => {
    const bytes = Buffer.alloc(4);
    bytes.writeUInt32BE(n);
    return bytes;
  };
  function chunk(name, bytes) {
    const payload = Buffer.concat([Buffer.from(name), bytes]);
    return Buffer.concat([u32(bytes.length), payload, u32(crc32(payload))]);
  }
  for (const type of [4, 6]) {
    const header = Buffer.concat([u32(1), u32(1), Buffer.from([16, type, 0, 0, 0])]);
    for (const alpha of [0, 1, 255, 256, 32767, 32768, 65535]) {
      const row = Buffer.alloc(type === 4 ? 5 : 9);
      row.writeUInt16BE(alpha, row.length - 2);
      const png = Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"),
        chunk("IHDR", header), chunk("IDAT", deflateSync(row)), chunk("IEND", Buffer.alloc(0))]);
      const result = await measurePng(png);
      assert.equal(result.status, !alpha ? "transparent" : alpha < 32768 ? "below-threshold" : "touching");
      assert.equal(result.cornerAlpha.topLeft, alpha >>> 8);
    }
  }
});
