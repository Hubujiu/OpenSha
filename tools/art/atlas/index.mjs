import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {existsSync, readFileSync, readdirSync, writeFileSync, renameSync} from "node:fs";
import {basename, join, resolve} from "node:path";
import {fileURLToPath} from "node:url";
import sharp from "sharp";
import {measurePng} from "../margins/index.mjs";
import {layerReview} from "./layers.mjs";
import {ref} from "../paths.mjs";

const repo = fileURLToPath(new URL("../../../", import.meta.url));
const read = path => JSON.parse(readFileSync(path, "utf8"));
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const style = digest(readFileSync(join(repo, ref)));
const fields = ["face", "build", "pose", "palette", "contrast", "scene", "review"];
const hasText = s => typeof s === "string" && s.trim().length > 0;
const order = ["left", "top", "right", "bottom"];

export function roster(batches, source = join(repo, "docs/tasks/hero-portraits/roster.csv")) {
  const [header, ...lines] = readFileSync(source, "utf8").replace(/^\uFEFF/, "").trimEnd().split(/\r?\n/);
  const names = header.split(",");
  assert.ok(batches.length && batches.every(x => /^[A-Z]\d{2}$/.test(x)), "请传入批次，如 C11 C12");
  const rows = lines.filter(line => batches.includes(line.split(",", 1)[0])).map(line => {
    // The project index contains only flat, unquoted fields. Reject a schema
    // change instead of associating a shifted column with the wrong portrait.
    const cells = line.split(",");
    assert.ok(!line.includes('"') && cells.length === names.length, "请核对图鉴索引的列格式");
    const r = Object.fromEntries(names.map((k, i) => [k, cells[i]]));
    const item = {batch:r.批次, name:r.武将, id:r.版本键, version:r.版本, camp:r.势力,
      pack:r.武将包, task:r.立绘要求, article:r.图鉴页, rev:Number(r.修订号)};
    assert.match(item.id, /^msgs-\d+-[a-z0-9]+$/);
    assert.equal(item.article, "https://wiki.biligame.com/msgs/" + item.name);
    assert.ok(Number.isSafeInteger(item.rev) && item.rev > 0 && hasText(item.version));
    return item;
  });
  assert.equal(new Set(rows.map(r => r.id)).size, rows.length, "版本键重复");
  assert.equal(new Set(rows.map(r => r.batch)).size, batches.length, "批次未知或重复");
  return rows;
}

// Only read files inside the explicitly supplied work area. Absolute paths
// logged at creation are compared by value, never followed as file pointers.
export function verifyInput(args, original, versionKey, prior, oldName) {
  const inputs = args.referenced_image_paths;
  assert.ok(args.transparent_background === true && hasText(args.prompt), "缺提示词或透明设置");
  assert.ok(Array.isArray(inputs) && inputs.length === 2, "须有两张实际输入图");
  const role = inputs.map(name => {
    assert.equal(typeof name, "string");
    const p = name.replaceAll("\\", "/");
    if ([original, oldName].some(n => n && p.endsWith("/reference/originals/" + n))) return "版本原画";
    if (p.endsWith("/eval/skill.png") || p.endsWith("/" + ref)) return "风格定稿";
    if (prior && p.includes("/studio-review/") && prior.has(basename(p))) return "待修稿";
    throw Error(versionKey + " 的参考图与版本不符");
  });
  if (!prior || role.includes("风格定稿")) {
    assert.deepEqual(role, ["版本原画", "风格定稿"], "首稿输入次序有误");
  } else {
    assert.ok(role.includes("待修稿") && role.includes("版本原画"), "未保留原画依据");
  }
  return role;
}

export function verifyPage(r, d) {
  for (const k of ["id", "batch", "name", "version", "article", "rev"]) {
    assert.equal(d[k], r[k], r.id + " 的 " + k + " 与索引不符");
  }
  assert.ok(d.verified === true && d.page === Number(r.id.split("-")[1]), r.id + " 的页号未核对");
  assert.ok(hasText(d.candidate) && d.candidate.startsWith("文件:") && !/头像|点击上传/.test(d.candidate),
    "形象文件未核实");
  // Some modes explicitly display the same picture. In that case the
  // version label, page identity, filename and original URL must all agree.
  const prefix = "文件:" + r.name + "-" + (r.version === "经典" ? "" : r.version + "-") + "经典形象.";
  const literal = d.candidate.startsWith(prefix) && /^(?:png|jpe?g|webp)$/i.test(d.candidate.slice(prefix.length));
  const card = d.checkedCard === true && d.cards?.some(c => c.url === d.url && "文件:" + c.alt === d.candidate &&
    c.version === r.version && Array.isArray(c.story) && (c.story.length === 0
      ? c.alt.startsWith(r.name+"-") && c.alt.includes("形象.")
      : c.story[0] === r.name && c.story[1] === r.version));
  assert.ok(literal || card, r.id + " 的文件不属于此版本");
  assert.match(d.url, /^https:\/\/patchwiki\.biligame\.com\/images\/msgs\/[\w/.%-]+$/);
  assert.ok(d.original?.startsWith(r.id + ".") && /^msgs-\d+-[a-z0-9]+\.(?:png|jpe?g|webp)$/.test(d.original),
    r.id + " 的原画文件名不匹配");
}

async function sourceImage(root, r, d) {
  verifyPage(r, d);
  const bytes = readFileSync(join(root,"reference","originals",d.original));
  assert.equal(digest(bytes), d.digest, r.id + " 的原画已变化");
  assert.notEqual(d.digest, "ba5cc5c2f3b81705c78251bf3c625ecd842a6cdcc9fb9d0ce5ab8fa76172408f",
    r.id + " 仍为月下剪影占位图");
  const info = await sharp(bytes).metadata();
  assert.ok(info.width === d.width && info.height === d.height, r.id + " 的原画尺寸不符");
  return {file:"../reference/originals/" + d.original, digest:d.digest, width:d.width,
    height:d.height, title:d.candidate, url:d.url, artist:d.artist || "署名待核"};
}

function versions(folder, files, key) {
  const main = key + ".png";
  const edits = files.filter(f => f.startsWith(key + "-r") && /^msgs-\d+-[a-z0-9]+-r[1-9]\d*\.png$/.test(f))
    .sort((a,b) => a.localeCompare(b, "en", {numeric:true}));
  const stages = ["first", "second", "third", "fourth", "fifth"];
  const rank = path => stages.indexOf(path.split("/").at(-2));
  const paths = [...files.filter(f => f.endsWith("/" + main) &&
    /^revisions\/[a-zA-Z0-9_/-]+\/msgs-\d+-[a-z0-9]+\.png$/.test(f)).sort((a,b) => rank(a)-rank(b) || a.localeCompare(b,"en",{numeric:true})),
    ...(files.includes(main) ? [main] : []), ...edits];
  return paths.map(f => ({
    file:f, args:read(join(folder, f.slice(0,-4) + ".json")),
    record:join(folder, f.slice(0,-4) + ".record.json")
  }));
}

export async function compile(root, rows) {
  const folder = join(root,"studio-review");
  const files = readdirSync(folder,{recursive:true}).map(f => f.replaceAll("\\", "/"));
  const groups = new Map(), seen = new Set(), output = [];
  assert.equal(digest(readFileSync(join(root, "eval/skill.png"))), style, "风格参考与仓库定稿不符");
  for (const r of rows) {
    if (!groups.has(r.batch)) {
      const path = join(root,"reference",r.batch + ".json");
      groups.set(r.batch, existsSync(path) ? read(path) : {});
    }
    const d = groups.get(r.batch)[r.id];
    const base = {...r, state:"核图中", note:d?.reason || r.task, drafts:[]};
    const list = versions(folder, files, r.id);
    const hasLayers = files.includes("layers/" + r.id + "/review.json") ||
      files.includes("layers/" + r.id + "/split/review.json") || files.includes("layers/" + r.id + "/split3/review.json");
    if (hasLayers) assert.ok(list.length > 0, r.id + " 有分层记录但无选稿");
    const check = "inspection/" + r.id + ".json";
    const hasCheck = files.includes(check);
    if (hasCheck) assert.ok(hasLayers, r.id + " 独立复核缺分层记录");
    if (d?.status !== "matched" || !d.original) {
      assert.equal(list.length, 0, r.id + " 没有已核实的版本原画，禁止补画");
      if (["missing","placeholder","scope"].includes(d?.status) || /^[XZ]/.test(r.batch)) base.state = "待核";
      output.push(base);
      continue;
    }
    base.source = await sourceImage(root,r,d);
    base.state = "已核图";
    base.note = d.note || "图鉴文件和修订已核对，尚无评审稿。";
    // A source may have been renamed to use its actual media type. Keep the
    // original invocation intact and require matching file evidence.
    const old = d.priorFile;
    if (old) {
      assert.equal(old.digest, d.digest);
      assert.equal(old.name, r.id + "." + d.candidate.split(".").at(-1));
      base.source.rename = old.note;
    }
    const prior = new Set();
    for (const {file,args,record} of list) {
      const role = verifyInput(args, d.original, r.id, prior.size ? prior : undefined, old?.name);
      const bytes = readFileSync(join(folder,file));
      const sha = digest(bytes);
      assert.ok(sha !== d.digest && sha !== style && !seen.has(sha), file + " 与输入或另一稿重复");
      seen.add(sha);
      const m = await measurePng(bytes);
      assert.ok(m.margins && m.width >= 720 && m.height * 2 === m.width * 3, file + " 需为 2∶3 透明 PNG");
      const note = existsSync(record) ? read(record) : {};
      base.drafts.push({file,sha,role,args:file.slice(0,-4) + ".json",width:m.width,height:m.height,
        margins:order.map(k => m.margins[k].pixels), corners:Object.values(m.cornerAlpha),status:m.status,
        review:note.firstReview || note.review || ""});
      prior.add(basename(file));
    }
    if (list.length) {
      const record = join(folder, r.id + ".record.json");
      const notes = existsSync(record) ? read(record) : {};
      const choice = (notes.selected || r.id) + ".png";
      const index = base.drafts.findIndex(draft => draft.file === choice);
      base.chosen = index < 0 ? list.length - 1 : index;
      if (notes.selected) assert.ok(index >= 0, r.id + " 选稿不存在");
      base.state = "复核中";
      base.note = "已出图，逐项对照尚未完成。";
      if (index >= 0 && fields.every(k => hasText(notes[k]))) {
        base.record = Object.fromEntries(fields.map(k => [k,notes[k]]));
        base.note = notes.review;
        base.drafts[index].review = notes.review;
        base.state = base.drafts[index].status === "pass" && !notes.needsRevision && !/^待修|需要重绘|需要修改/.test(notes.review)
          ? "待复核" : "待修";
      }
    }
    if (hasLayers) {
      assert.ok(base.record, r.id + " 缺选稿对照记录");
      base.layers = await layerReview(folder, base, base.drafts[base.chosen], d.original, seen, style);
      if (base.layers.status === "需修改") base.state = "待修";
    }
    if (hasCheck) {
      const note = read(join(folder,check));
      const expected = {id:r.id, name:r.name, source_sha256:base.source.digest,
        selection_sha256:base.drafts[base.chosen].sha, figure_sha256:base.layers.figure.sha,
        paper_sha256:base.layers.paper.sha};
      if (base.layers.exact) {
        expected.mask_sha256 = base.layers.mask.sha;
        if (base.layers.foreground) expected.foreground_sha256=base.layers.foreground.sha;
        else assert.equal(note.foreground_sha256,undefined,r.id+" 独立复核多出前景层");
        if (base.layers.underpaint) expected.underpaint_sha256 = base.layers.underpaint.sha;
        else assert.equal(note.underpaint_sha256, undefined, r.id + " 独立复核多出补全背景");
      }
      for (const [key,value] of Object.entries(expected)) {
        assert.equal(note[key], value, r.id + " 独立复核与当前版本或文件不符 " + key);
      }
      const keys = ["face","clothes","pose","props","camera","scene","review","layerReview"];
      assert.ok(keys.every(k => hasText(note[k])), r.id + " 独立复核缺少逐项意见");
      for (const s of [note.imageStatus,note.layerStatus]) {
        assert.ok(["需修改","待复核"].includes(s), r.id + " 独立复核不能代替人工验收");
        if (s === "需修改") base.state = "待修";
      }
      base.inspection = Object.fromEntries([...keys,"imageStatus","layerStatus"].map(k => [k,note[k]]));
    }
    output.push(base);
  }
  return output;
}

export function report(rows) {
  const template = readFileSync(new URL("./template.html", import.meta.url),"utf8");
  const js = readFileSync(new URL("./view.js", import.meta.url),"utf8");
  return template.replace("__LOGIC__", () => js).replace("__RECORDS__", () => JSON.stringify(rows).replaceAll("<","\\u003c"));
}

if (import.meta.main) {
  const [parent, ...batches] = process.argv.slice(2);
  if (!parent || !batches.length) throw Error("用法  node tools/art/atlas/index.mjs 工作目录 C11 [C12 …]");
  const root = resolve(parent), out = join(root,"studio-review");
  const rows = await compile(root,roster(batches));
  for (const [name,data] of [["index.html",report(rows)],["atlas.json",JSON.stringify(rows,null,2)+"\n"]]) {
    writeFileSync(join(out,name+".part"),data);
    renameSync(join(out,name+".part"),join(out,name));
  }
  console.log(rows.length + " 个版本，" + rows.filter(r=>r.record).length + " 个版本已记录原画对照。");
  console.log(join(out,"index.html"));
}
