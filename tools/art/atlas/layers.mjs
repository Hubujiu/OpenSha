import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {existsSync, readFileSync} from "node:fs";
import {join} from "node:path";
import sharp from "sharp";
import {measurePng} from "../margins/index.mjs";

const read = file => JSON.parse(readFileSync(file, "utf8"));
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const hasText = s => typeof s === "string" && s.trim().length > 0;
const order = ["left", "top", "right", "bottom"];

// Compare the two silhouettes at native resolution, without creating or
// modifying any image. This cannot determine whether the faces match.
export function overlap(master, paper, figure) {
  assert.ok(master.length === paper.length && paper.length === figure.length);
  let missing = 0, extra = 0, common = 0;
  for (let i = 0; i < master.length; i++) {
    const source = master[i] >= 128;
    const layered = Math.round(figure[i] + (255 - figure[i]) * paper[i] / 255) >= 128;
    if (source && layered) common++;
    else if (source) missing++;
    else if (layered) extra++;
  }
  const union = common + missing + extra;
  assert.ok(union, "空轮廓不可比较");
  return {common, missing, extra, ratio: common / union};
}

// The review is committed last. A worker may still be drawing the second
// layer when the atlas is rebuilt. Never advertise a half-written pair.
export async function layerReview(folder, r, selected, original, seen, style) {
  const dir = "layers/" + r.id + "/";
  const record = join(folder, dir, "review.json");
  if (!existsSync(record)) return;
  const note = read(record);
  assert.ok(note.id === r.id && note.name === r.name, r.id + " 分层人物不符");
  assert.equal(note.source_sha256, r.source.digest, r.id + " 分层参考不符");
  assert.equal(note.selection_sha256, selected.sha, r.id + " 分层依据已换稿");
  assert.ok(["待复核", "需修改"].includes(note.status) && hasText(note.review), r.id + " 缺分层说明");
  const out = {review:note.review, status:note.status};
  for (const part of ["paper", "figure"]) {
    const file = dir + part + ".png", args = dir + part + ".json";
    const bytes = readFileSync(join(folder, file)), sha = digest(bytes);
    assert.ok(hasText(note[part]) && sha === note[part + "_sha256"], file + " 缺记录或文件已变更");
    assert.ok(!seen.has(sha) && sha !== r.source.digest && sha !== style, file + " 重复使用图像");
    seen.add(sha);
    const input = read(join(folder, args));
    assert.ok(input.transparent_background === true && hasText(input.prompt) &&
      Array.isArray(input.referenced_image_paths) && input.referenced_image_paths.length,
      file + " 缺分层输入");
    const paths = input.referenced_image_paths.map(s => s.replaceAll("\\", "/"));
    const main = "/studio-review/" + selected.file;
    const prior = "/studio-review/" + dir + "first/" + part + ".png";
    const version = "/reference/originals/" + original;
    const seed = s => s.endsWith(main) || s.endsWith(version);
    const earlier = s => s.endsWith(prior) || s.endsWith("/studio-review/" + file);
    assert.ok(paths.every(s => seed(s) || earlier(s)), file + " 分层输入与版本不符");
    if (paths.some(earlier)) {
      const first = join(folder, dir, "first", part);
      assert.ok(existsSync(first + ".png") && existsSync(first + ".json"), file + " 分层初稿未保留");
      const args = read(first + ".json");
      const initial = args.referenced_image_paths.map(s => s.replaceAll("\\", "/"));
      assert.ok(args.transparent_background === true && hasText(args.prompt) &&
        initial[0]?.endsWith(main) && initial.every(seed), file + " 分层初稿选图不符");
    }
    assert.ok(paths.some(s => s.endsWith(main) || earlier(s)), file + " 未引用分层选稿");
    const m = await measurePng(bytes);
    assert.ok(m.margins && m.width === selected.width && m.height === selected.height,
      file + " 透明层须与选稿同尺寸");
    out[part] = {file, sha, args, note:note[part], status:m.status, margins:order.map(k => m.margins[k].pixels)};
    if (m.status !== "pass") out.status = "需修改";
  }
  const inputs = [selected, out.paper, out.figure];
  const planes = await Promise.all(inputs.map(img =>
    sharp(join(folder,img.file)).extractChannel("alpha").raw().toBuffer()));
  out.coverage = overlap(...planes);
  return out;
}
