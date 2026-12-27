import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pack } from "../../standard/pack.ts";
import { reconcile } from "./sheet.mjs";

const generate = (rows = [], cards = pack) => reconcile(rows, {fillMissing: true, cards});
const tool = join(import.meta.dirname, "index.mjs");
const example = join(import.meta.dirname, "example.json");

function cli(...args) {
  const result = spawnSync(process.execPath, [tool, ...args], {encoding: "utf8", windowsHide: true});
  assert.ifError(result.error);
  return result;
}

function temporary(t) {
  const parent = join(import.meta.dirname, "../../.nsh/voice-sheet");
  mkdirSync(parent, {recursive: true});
  const dir = mkdtempSync(join(parent, "test-"));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  return dir;
}

test("按牌名合并实体牌，保留三种杀，排除全部装备", () => {
  const rows = generate();
  assert.equal(pack.length, 162);
  assert.equal(new Set(pack.map(c => c.name)).size, 45);
  assert.equal(rows.length, 21);
  const names = [...new Set(pack.filter(c => c.family !== "装备").map(c => c.name))];
  assert.deepEqual(rows.map(r => r.牌名), names);
  assert.ok(["杀", "火杀", "雷杀"].every(name => names.includes(name)));
  assert.deepEqual(["基本","锦囊","延时"].map(k => rows.filter(r => r.类别 === k).length), [6,12,3]);
  for (const row of rows) {
    assert.ok(row.候选短句 && row.读音提示 && row.读音提示 !== "待核");
    assert.deepEqual(row.文案, {授权状态: "待核", 来源记录: ""});
    assert.deepEqual(row.录音, {授权状态: "待核", 来源记录: "", 录音编号: ""});
    assert.equal(row.验收状态, "待验收");
  }
  assert.deepEqual(reconcile(rows), rows);
});

test("表内重名、装备、未知和错类均拒绝，重建时也不吞掉旧行", () => {
  const rows = generate();
  const first = rows[0];
  for (const [problem, message] of [
    [[...rows, first], /重复.*杀/],
    [[{...first, 牌名: "未登记牌"}], /未知/],
    [[{...first, 牌名: "青釭剑", 类别: "装备"}], /装备/],
    [[{...first, 类别: "延时"}], /类别/],
  ]) {
    assert.throws(() => reconcile(problem), message);
    assert.throws(() => generate(problem), message);
  }
  assert.throws(() => reconcile(rows.slice(1)), /缺少牌面.*杀/);
  assert.deepEqual(generate(rows.slice(1)), rows);
});

test("拒绝缺字段、空白文案、类型错误、意外字段和无效状态", () => {
  const [first] = generate();
  assert.throws(() => generate({}), /数组/);
  assert.throws(() => generate([null]), /对象/);
  const missing = structuredClone(first);
  delete missing.录音.来源记录;
  assert.throws(() => generate([missing]), /录音缺少来源记录/);
  for (const [patch, message] of [
    [{候选短句:" "}, /候选短句/],
    [{读音提示:"\t"}, /读音提示/],
    [{备注:false}, /文本/],
    [{授权状态:"已授权"}, /未识别字段/],
    [{文案:{...first.文案, 授权状态:"通过"}}, /授权状态无效/],
    [{验收状态:"同意"}, /验收状态无效/],
  ]) assert.throws(() => generate([{...first, ...patch}]), message);
});

test("文案与录音独立核对凭据，录音编号和验收状态不可越级", () => {
  const rows = generate();
  const row = rows[0];
  row.文案.授权状态 = "已授权";
  for (const placeholder of ["  ", "待核", "-", "N/A", "未提供", "无记录", "暂缺", "暂无录音", "暂无凭据。"]) {
    row.文案.来源记录 = placeholder;
    assert.throws(() => reconcile(rows), /文案缺少来源记录/);
  }
  row.文案.来源记录 = "DEMO-TEXT-001";
  reconcile(rows);
  row.验收状态 = "通过";
  assert.throws(() => reconcile(rows), /验收/);
  row.录音.授权状态 = "已授权";
  assert.throws(() => reconcile(rows), /录音缺少来源记录/);
  row.录音.来源记录 = "DEMO-RIGHTS-001";
  assert.throws(() => reconcile(rows), /缺少录音编号/);
  row.录音.录音编号 = "未录";
  assert.throws(() => reconcile(rows), /缺少录音编号/);
  row.录音.录音编号 = "DEMO-TAKE-001";
  assert.deepEqual(generate(rows), rows);
  for (const reading of ["—", "待核", "暂无读音"]) {
    assert.throws(() => generate([{...row, 读音提示: reading}]), /验收/);
  }
  assert.throws(() => generate([{...row, 录音: {...row.录音, 录音编号: "暂无录音"}}]), /录音编号/);
  row.文案.授权状态 = "未授权";
  assert.throws(() => reconcile(rows), /验收/);
});

test("当牌表发生变化，保留编辑，新牌不继承授权，改名、异类和删除须复核", () => {
  const base = {name: "杀", family: "基本"};
  const [edited] = generate([], [base]);
  edited.备注 = "人工写入\n第二行";
  const cards = [{name:"新牌", family:"锦囊"}, base, base];
  const rows = generate([edited], cards);
  assert.equal(rows[0].牌名, "新牌");
  assert.equal(rows[0].读音提示, "待核");
  assert.equal(rows[0].文案.授权状态, "待核");
  assert.deepEqual(rows[1], edited);
  assert.throws(() => generate(rows, [base]), /未知/);
  assert.throws(() => generate([], [base, {...base, family: "装备"}]), /同名异类/);
  assert.throws(() => generate([], [{name:"测试牌", family:"新类"}]), /无效/);
});

test("示例补全和重复生成结果稳定，保留录入内容、中文标点和换行", t => {
  const dir = temporary(t);
  const input = join(dir, "原表.json"), output = join(dir, "新表.json");
  const partial = JSON.parse(readFileSync(example, "utf8"));
  partial[0].备注 += '\n「轻声」, "第二次" 💬  ';
  const before = "\uFEFF" + JSON.stringify(partial);
  writeFileSync(input, before);
  const result = cli("generate", input, "--out", output);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, "");
  assert.equal(readFileSync(input, "utf8"), before);
  const after = readFileSync(output, "utf8");
  const rows = JSON.parse(after);
  assert.equal(rows.length, 21);
  assert.deepEqual(rows.find(r => r.牌名 === "雷杀"), partial[0]);
  assert.equal(cli("generate", output).stdout, after);
  assert.equal(cli("generate").stdout, JSON.stringify(generate(), null, 2) + "\n");
  const checked = cli("check", output);
  assert.equal(checked.status, 0, checked.stderr);
  assert.match(checked.stdout, /21 种[\s\S]*文案已授权 0[\s\S]*已登记录音 1[\s\S]*录音已授权 0[\s\S]*验收通过 0/);
  assert.equal(readFileSync(output, "utf8"), after);
});

test("CLI 校验失败退出非零，不覆盖旧文件，不输出半张清单", t => {
  const dir = temporary(t);
  const file = join(dir, "清单.json");
  const old = JSON.stringify(generate());
  writeFileSync(file, old);
  const help = cli("--help");
  assert.equal(help.status, 0);
  assert.match(help.stdout, /generate[\s\S]*check/);
  for (const args of [["check"], ["check", example], ["check", file, "--out", file],
    ["generate", file, "--out", file], ["generate", file, "意外参数"], ["generate", "--unknown"],
    ["generate", join(dir, "不存在.json")]]) {
    const result = cli(...args);
    assert.equal(result.status, 1, args.join(" "));
    assert.ok(result.stderr.trim());
    assert.equal(result.stdout, "");
  }
  assert.equal(readFileSync(file, "utf8"), old);
  for (const bad of ["[", Buffer.from([0x5b, 0x22, 0xff, 0x22, 0x5d])]) {
    writeFileSync(file, bad);
    const result = cli("generate", file);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /UTF-8 JSON/);
    assert.equal(result.stdout, "");
  }
});

test("拒绝重复的备注及嵌套凭据，完整保留引号、网址与冒号", t => {
  const file = join(temporary(t), "notes.json");
  const rows = generate();
  rows[0].备注 = '原句 "侧翼:\\甲" https://example.invalid:123/';
  const text = JSON.stringify(rows);
  writeFileSync(file, text);
  assert.equal(JSON.parse(cli("generate", file).stdout)[0].备注, rows[0].备注);
  for (const bad of [text.replace('"备注":', '"备注":"前一份","备注":'),
                     text.replace('"来源记录":', '"来源记录":"第一条","来源记录":')]) {
    writeFileSync(file, bad);
    for (const cmd of ["check", "generate"]) {
      const result = cli(cmd, file);
      assert.equal(result.status, 1);
      assert.equal(result.stdout, "");
      assert.match(result.stderr, /重复字段/);
    }
  }
});
