import assert from "node:assert/strict";
import {mkdirSync, readFileSync, writeFileSync} from "node:fs";
import {join} from "node:path";
import sharp from "sharp";

// No inpainting or resampling. Copy each source quadruple once, including
// RGB hidden under alpha 0. The unused layer must have four zero bytes.
export function partition(rgba, mask) {
  assert.ok(Buffer.isBuffer(rgba) && Buffer.isBuffer(mask) &&
    mask.length > 0 && rgba.length === 4 * mask.length, "选稿与蒙版大小不符");
  const figure = Buffer.alloc(rgba.length), paper = Buffer.alloc(rgba.length);
  let front = 0, back = 0;
  for (let p = 0, i = 0; p < mask.length; p++, i += 4) {
    if (mask[p] !== 0 && mask[p] !== 255) throw Error("蒙版像素只能是 0 或 255");
    const alpha = rgba[i + 3], onFigure = mask[p] === 255 && alpha !== 0;
    const target = onFigure ? figure : paper;
    target.writeUInt32LE(rgba.readUInt32LE(i), i);
    if (alpha >= 128) {
      if (onFigure) front++;
      else back++;
    }
  }
  assert.ok(front && back, "人物和纸底都应有可见内容");
  return {figure, paper, pixels:mask.length, front, back};
}

export async function decode(bytes, isMask, size) {
  const image = sharp(bytes, {failOn:"warning", ignoreIcc:true});
  const m = await image.metadata();
  // Check the stored IHDR. libvips can present an indexed PNG with tRNS
  // as four decoded channels, or a low-bit mask as unsigned bytes.
  assert.ok(m.format === "png" && m.depth === "uchar" && bytes[24] === 8 && (m.pages ?? 1) === 1,
    "精确分层仅支持单帧 8 位 PNG");
  assert.ok(isMask ? bytes[25] === 0 && m.channels === 1 && !m.hasAlpha
    : bytes[25] === 6 && m.channels === 4 && m.hasAlpha,
    isMask ? "需要单通道灰度蒙版" : "需要 RGBA 选稿和图层");
  // APNG animation control precedes the first image data chunk.
  for (let offset = 8; offset + 12 <= bytes.length; offset += bytes.readUInt32BE(offset) + 12) {
    const type = bytes.toString("ascii",offset + 4,offset + 8);
    if (type === "IDAT") break;
    assert.notEqual(type,"acTL","精确分层仅支持单帧 8 位 PNG");
  }
  if (size) assert.ok(m.width === size.width && m.height === size.height, "精确分层尺寸不符");
  const data = await image.toColourspace(isMask ? "b-w" : "srgb").raw().toBuffer();
  return {width:m.width, height:m.height, data};
}

export async function splitPng(selection, mask) {
  const master = await decode(selection, false);
  const plane = await decode(mask, true, master);
  const pieces = partition(master.data, plane.data);
  return {width:master.width, height:master.height, ...pieces};
}

export async function verifySplit(selection, mask, figure, paper) {
  // Independently reassemble the two decoded files. Do not repeat partition()
  // as a test oracle, or use premultiplied alpha for hidden RGB.
  const source = await decode(selection, false);
  const {data:plane} = await decode(mask, true, source);
  const {data:fg} = await decode(figure, false, source);
  const {data:bg} = await decode(paper, false, source);
  let front = 0, back = 0;
  for (let p = 0, i = 0; p < plane.length; p++, i += 4) {
    if (plane[p] !== 0 && plane[p] !== 255) throw Error("蒙版像素只能是 0 或 255");
    const onFigure = fg[i + 3] !== 0, alpha = source.data[i + 3];
    if ((onFigure ? bg : fg).readUInt32LE(i) !== 0 ||
        (onFigure ? fg : bg).readUInt32LE(i) !== source.data.readUInt32LE(i) ||
        onFigure !== (alpha !== 0 && plane[p] === 255)) {
      throw Error(`图层与选稿或蒙版对应位置的 RGBA 不符 (${p % source.width}, ${Math.floor(p / source.width)})`);
    }
    if (alpha >= 128) {
      if (onFigure) front++;
      else back++;
    }
  }
  assert.ok(front && back, "人物和纸底都应有可见内容");
  return {pixels:plane.length, front, back, mismatches:0, overlap:0};
}

export async function writeSplit(selection, mask, directory) {
  const result = await splitPng(selection, mask);
  const raw = {width:result.width, height:result.height, channels:4};
  const encode = part => sharp(result[part], {raw}).png({compressionLevel:5, adaptiveFiltering:true}).toBuffer();
  const [figure,paper] = await Promise.all([encode("figure"), encode("paper")]);
  const check = await verifySplit(selection, mask, figure, paper);
  // Never overwrite another run, its selection, or its mask.
  mkdirSync(directory);
  for (const [name,bytes] of Object.entries({figure,paper,mask})) {
    writeFileSync(join(directory,name+".png"),bytes,{flag:"wx"});
  }
  return check;
}

if (import.meta.main) {
  const [selection, mask, directory, ...extra] = process.argv.slice(2);
  if (!directory || extra.length) throw Error("用法  node tools/art/atlas/split.mjs 选稿.png 蒙版.png 新目录");
  const check = await writeSplit(readFileSync(selection), readFileSync(mask), directory);
  console.log(check.pixels + " 个像素与选稿逐通道一致。仍须目检各层轮廓。");
}
