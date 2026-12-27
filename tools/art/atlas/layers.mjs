import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {existsSync, readFileSync} from "node:fs";
import {join} from "node:path";
import sharp from "sharp";
import {verifySplit} from "./split.mjs";
import {stackOrder,verifyForeground} from "./foreground.mjs";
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
  const split = dir + "split/";
  const precise = join(folder, split, "review.json");
  const split3 = dir + "split3/";
  const foreground = join(folder,split3,"review.json");
  if (existsSync(foreground)) {
    assert.ok(!existsSync(precise),r.id + " 有两份原位分层记录，请移存旧记录");
    return foregroundReview(folder,split3,read(foreground),r,selected,seen,style);
  }
  if (!existsSync(record)) {
    if (!existsSync(precise)) return;
    return splitReview(folder, split, read(precise), r, selected, undefined, seen, style);
  }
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
  if (existsSync(precise)) {
    return splitReview(folder, split, read(precise), r, selected, out, seen, style);
  }
  const inputs = [selected, out.paper, out.figure];
  const planes = await Promise.all(inputs.map(img =>
    sharp(join(folder,img.file)).extractChannel("alpha").raw().toBuffer()));
  out.coverage = overlap(...planes);
  return out;
}

// The trial figure informs the mask. Its background is a separate full
// plate for inspection only. Neither is part of the exact composite.
async function splitReview(folder, dir, note, r, selected, trial, seen, style) {
  const bindings = {id:r.id, name:r.name, method:"rgba-partition-v1", source_sha256:r.source.digest,
    selection_sha256:selected.sha, seed_figure_sha256:trial?.figure.sha, underpaint_sha256:trial?.paper.sha};
  if (!trial) assert.equal(note.basis, "selection-only", r.id + " 缺精确分层对应的试稿记录");
  else assert.notEqual(note.basis, "selection-only", r.id + " 精确分层依据与试稿记录冲突");
  for (const [k,value] of Object.entries(bindings)) {
    assert.equal(note[k], value, r.id + " 精确分层依据不符 " + k);
  }
  assert.ok(["待复核","需修改"].includes(note.status) &&
    [note.review,note.figure,note.paper].every(hasText), r.id + " 缺精确分层记录");
  const out = {review:note.review, status:note.status};
  if (trial) {
    out.underpaint = trial.paper;
    out.trial = {figure:trial.figure, review:trial.review, status:trial.status};
    if (trial.paper.status !== "pass") out.status = "需修改";
  }
  const bytes = {};
  for (const part of ["mask","figure","paper"]) {
    const file = dir + part + ".png";
    bytes[part] = readFileSync(join(folder,file));
    const sha = digest(bytes[part]);
    assert.equal(sha, note[part + "_sha256"], file + " 精确分层文件已变更");
    out[part] = {file,sha};
    if (part === "mask") continue;
    assert.ok(!seen.has(sha) && sha !== style && sha !== r.source.digest, file + " 重复使用图像");
    seen.add(sha);
    const m = await measurePng(bytes[part]);
    assert.ok(m.margins && m.width === selected.width && m.height === selected.height,
      file + " 精确分层需与选稿同尺寸");
    Object.assign(out[part], {note:note[part], status:m.status, margins:order.map(k => m.margins[k].pixels)});
    if (m.status !== "pass") out.status = "需修改";
  }
  const master = readFileSync(join(folder,selected.file));
  assert.equal(digest(master), selected.sha, r.id + " 分层时选稿已变化");
  out.exact = await verifySplit(master, bytes.mask, bytes.figure, bytes.paper);
  out.coverage = {common:out.exact.front + out.exact.back, missing:0, extra:0, ratio:1};
  return out;
}

async function foregroundReview(folder,dir,note,r,selected,seen,style) {
  const bindings={id:r.id,name:r.name,method:"rgba-partition-v2",source_sha256:r.source.digest,
    selection_sha256:selected.sha,basis:"selection-only",order:[...stackOrder]};
  for(const [k,v] of Object.entries(bindings)) assert.deepEqual(note[k],v,r.id+" 三层分层依据不符 "+k);
  assert.ok(["需修改","待复核"].includes(note.status)&&
    [note.review,...stackOrder.map(k=>note[k])].every(hasText),r.id+" 三层记录不完整");
  const out={review:note.review,status:note.status}, bytes={};
  for(const k of ["mask",...stackOrder]) {
    const file=dir+k+".png", b=readFileSync(join(folder,file)),sha=digest(b);
    assert.equal(sha,note[k+"_sha256"],file+" 文件摘要不符");
    bytes[k]=b;out[k]={file,sha,note:note[k]};
    if(k==="mask")continue;
    assert.ok(!seen.has(sha)&&sha!==style&&sha!==r.source.digest,file+" 重复使用图像");
    seen.add(sha);
    const m=await measurePng(b);
    assert.ok(m.margins&&m.width===selected.width&&m.height===selected.height,file+" 三层尺寸不符");
    Object.assign(out[k],{status:m.status,margins:order.map(k=>m.margins[k].pixels)});
    // No independent master-margin requirement for complementary cutouts.
  }
  const master=readFileSync(join(folder,selected.file));
  assert.equal(digest(master),selected.sha,r.id+" 选稿已变化");
  const {evidence:e}=await verifyForeground(master,bytes.mask,Object.fromEntries(stackOrder.map(k=>[k,bytes[k]])),note.order);
  assert.deepEqual(read(join(folder,dir,"evidence.json")),e,r.id+" 分层验算记录不同");
  out.card={...e.card};
  for(const k of ["master","composite","diff"]) {
    const file=dir+"card-"+k+".png";
    assert.equal(digest(readFileSync(join(folder,file))),e.card.sha256[k],file+" 卡位证据已变化");
    out.card[k]=file;
  }
  out.exact={pixels:e.pixels,mismatches:e.mismatches,overlap:e.overlap,order:e.order};
  out.coverage={common:e.geometry.master.count,missing:0,extra:0,ratio:1};
  out.geometry=e.geometry;
  return out;
}
