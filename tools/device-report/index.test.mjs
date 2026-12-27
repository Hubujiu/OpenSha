import test from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {parseSamples, summarize} from "./index.mjs";

const sample = {
  version: "test", platform: "Web", runtime: "浏览器", deviceTier: "中档 A",
  scene: "play", warmed: false, simulated: true
};
const parse = rows => parseSamples(JSON.stringify(rows), ".json");
const json = rows => summarize(parse(rows));
const csv = body => parseSamples(body, ".csv");
const cli = (...args) => spawnSync(process.execPath, ["index.mjs", ...args],
  {cwd: import.meta.dirname, encoding: "utf8"});

test("单帧的中位数、P95 和最大值相同，未测内存和零字节分开表示", () => {
  const [g] = json([{...sample, sampleCount: 1, frameMs: [18.75], installBytes: 0}]);
  assert.deepEqual(g, {
    ...sample, runs: 1, frameRuns: 1, rssRuns: 0, installRuns: 1,
    sampleCount: 1, medianMs: 18.75, p95Ms: 18.75, maxFrameMs: 18.75,
    peakRssBytes: null, installBytes: 0
  });
});

test("跨次合并原始帧，20 帧的 P95 取第 19 帧，长尾峰值单列", () => {
  const rows = [
    {...sample, frameMs: [777], peakRssBytes: 120, installBytes: 300},
    {...sample, frameMs: Array.from({length: 19}, (_, i) => 19 - i), peakRssBytes: 40, installBytes: 400},
    {...sample, frameMs: null, installBytes: null}
  ];
  const [g] = json(rows);
  assert.deepEqual([g.runs, g.sampleCount, g.frameRuns, g.rssRuns, g.installRuns], [3, 20, 2, 2, 2]);
  assert.deepEqual([g.medianMs, g.p95Ms, g.maxFrameMs], [10.5, 19, 777]);
  assert.deepEqual([g.peakRssBytes, g.installBytes], [120, 400]);
  const [odd] = json([...rows, {...sample, frameMs: [888]}]);
  assert.deepEqual([odd.medianMs, odd.p95Ms, odd.maxFrameMs], [11, 777, 888]);
});

test("缺项、null 和空数组均保留未测，缺帧时也能单独比较内存", () => {
  const [g] = json([sample, {...sample, frameMs: null}, {...sample, frameMs: [], peakRssBytes: 42}]);
  for (const k of ["sampleCount", "medianMs", "p95Ms", "maxFrameMs", "installBytes"]) assert.equal(g[k], null);
  assert.deepEqual([g.runs, g.frameRuns, g.rssRuns, g.peakRssBytes], [3, 0, 1, 42]);
});

test("版本、平台、运行时、设备档位、场景、预热及模拟标记分别分组，文件顺序不影响结果", () => {
  const rows = [{}, {version: "next"}, {platform: "Windows"}, {runtime: "原生"}, {deviceTier: "高档"},
    {scene: "cold-start"}, {scene: "first-table"}, {scene: "return-lobby"}, {warmed: true}, {simulated: false}]
    .map((change, i) => ({...sample, ...change, frameMs: [i + 1]}));
  const groups = json(rows);
  assert.equal(groups.length, rows.length);
  assert(groups.every(g => g.runs === 1 && g.sampleCount === 1));
  assert.deepEqual(json(rows.reverse()), groups);
});

test("单位、负数、计数、标记和分组键严格校验，错误中不打印输入值", () => {
  const privateText = "do-not-print";
  for (const invalid of [
    {frameUs: [250]}, {frameMs: ["42ms"]}, {peakRssMiB: 10}, {installBytes: "10 MB"},
    {frameMs: [-0.1]}, {frameMs: [null]}, {frameMs: "1"}, {peakRssBytes: -1}, {installBytes: -3},
    {peakRssBytes: 4.5}, {installBytes: Number.MAX_SAFE_INTEGER + 1},
    {sampleCount: 4, frameMs: [1]}, {sampleCount: -1}, {sampleCount: 3},
    {scene: "unknown"}, {scene: "constructor"}, {platform: " "}, {runtime: "web\nnative"},
    {scene: "cold-start", warmed: true}, {warmed: "false"}, {simulated: 0}, {serial: privateText}, {account: privateText}
  ]) assert.throws(() => parse([sample, {...sample, ...invalid}]), error =>
    error.message.includes("第 2 条") && !error.message.includes(privateText));
  for (const key of Object.keys(sample)) assert.throws(() => parse([{...sample, [key]: undefined}]));
  for (const text of ["[", "[]", "{}", "[null]"])
    assert.throws(() => parseSamples(text, ".json"));
  const overflow = JSON.stringify([{...sample, frameMs: [350]}]).replace("[350]", "[1e400]");
  assert.throws(() => parseSamples(overflow, ".json"), /frameMs/);
});

test("UTF-8 BOM、CSV 引号、逗号、空字段与 JSON 含义一致", () => {
  const header = "version,platform,runtime,deviceTier,scene,warmed,simulated,frameMs,sampleCount,peakRssBytes,installBytes";
  const line = 'test,Web,"浏览器,""A""",中档 A,play,false,true,0 15.5,2,,0';
  const rows = [{...sample, runtime: '浏览器,"A"', frameMs: [0, 15.5], sampleCount: 2, peakRssBytes: null, installBytes: 0}];
  assert.deepEqual(csv("\uFEFF" + header + "\r\n" + line + "\r\n"), parseSamples("\uFEFF" + JSON.stringify(rows), ".json"));
  for (const bad of [line + ",", line.slice(0, -2), line.replace("15.5", "15.5ms"),
    line.replace("15.5", "-1"), line.replace("false", ""), line.replace('浏览器,', '浏览器",')])
    assert.throws(() => csv(header + "\n" + bad));
  for (const name of ["frameMs", "peakRssMiB", "serial"]) assert.throws(() => csv(header + "," + name + "\n" + line + ",0"));
});

test("命令行只读整合两种样例，明确标注模拟、覆盖次数、未测及字节换算", () => {
  const files = ["simulated.json", "simulated.csv"];
  const originals = files.map(file => readFileSync(new URL(file, import.meta.url), "utf8"));
  const plain = cli(...files);
  assert.equal(plain.status, 0, plain.stderr);
  assert.equal(plain.stdout.match(/【模拟】/g)?.length, 6);
  assert.doesNotMatch(plain.stdout, /【实测】/);
  assert.match(plain.stdout, /常驻内存峰值（1\/2 次） 167772160 B \(160\.00 MiB\)/);
  assert.match(plain.stdout, /样本 未测/);
  const structured = cli("--json", ...files);
  assert.equal(structured.status, 0, structured.stderr);
  const groups = JSON.parse(structured.stdout);
  assert.equal(groups.length, 6);
  assert(groups.every(g => g.simulated));
  assert.equal(groups.find(g => g.scene === "return-lobby").sampleCount, null);
  const both = groups.find(g => g.runs === 2);
  assert.deepEqual([both.sampleCount, both.medianMs, both.rssRuns], [6, 16.5, 1]);
  files.forEach((file, i) => assert.equal(readFileSync(new URL(file, import.meta.url), "utf8"), originals[i]));
});

test("命令行支持帮助，输入不完整时非零退出且不发布部分汇总", () => {
  const help = cli("--help");
  assert.equal(help.status, 0);
  assert.match(help.stdout, /--json/);
  for (const args of [[], ["--unknown"], ["index.mjs"], ["simulated.csv", "do-not-print.json"]]) {
    const result = cli(...args);
    assert.equal(result.status, 1);
    assert.equal(result.stdout, "");
    assert(result.stderr.trim());
    assert.doesNotMatch(result.stderr, /do-not-print/);
  }
});

test("模拟标记和测量值都不可重复，字符串内的冒号与引号保留", () => {
  const row = {...sample, runtime: 'web:"A:B"', frameMs: [1, 2]};
  const text = JSON.stringify([row]);
  assert.deepEqual(parseSamples(text, ".json"), [row]);
  for (const bad of [
    text.replace('"simulated":true', '"simulated":true,"\\u0073imulated":false'),
    text.replace('"frameMs":', '"frameMs":[99],"frameMs":'),
  ]) assert.throws(() => parseSamples(bad, ".json"), /重复字段/);
});
