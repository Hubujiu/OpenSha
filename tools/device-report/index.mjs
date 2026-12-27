import {readFileSync} from "node:fs";
import {extname} from "node:path";
import {parseArgs} from "node:util";

const scenes = {
  "cold-start": "冷启动", "first-table": "首次进入牌桌",
  "play": "连续出牌", "return-lobby": "退回大厅"
};
const labels = ["version", "platform", "runtime", "deviceTier", "scene"];
const flags = ["warmed", "simulated"];
const dimensions = [...labels, ...flags];
const metrics = ["frameMs", "sampleCount", "peakRssBytes", "installBytes"];
const fields = new Set([...dimensions, ...metrics]);
const usage = `用法  node tools/device-report/index.mjs [--json] <文件.json|文件.csv> [...]
按版本、平台、运行时、设备档位、场景、预热与模拟标记离线汇总。
每条记录是一段采样窗口。frameMs 使用毫秒，内存和安装体积使用字节。
--json  输出原始数值，未测为 null。默认输出中文报告。
示例  node tools/device-report/index.mjs tools/device-report/simulated.json
采样步骤和字段见 tools/device-report/README.md。`;

class InputError extends Error {}
function requireInput(ok, message) {
  if (!ok) throw new InputError(message);
}

// Captures fit on one line. Quoted CSV cells may contain commas and doubled quotes.
function cells(line) {
  const cell = /(?:"((?:[^"]|"")*)"|([^",]*))(,|$)/y;
  const values = [];
  while (true) {
    const match = cell.exec(line);
    requireInput(match, "CSV 引号不匹配或含跨行单元格");
    values.push(match[1] === undefined ? match[2].trim() : match[1].replaceAll('""', '"'));
    if (!match[3]) return values;
  }
}

function fromCsv(name, value) {
  if (labels.includes(name)) return value;
  if (flags.includes(name)) return value === "true" ? true : value === "false" ? false : null;
  if (!value.trim()) return null;
  const number = token => /^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(token) ? Number(token) : NaN;
  return name === "frameMs" ? value.trim().split(/\s+/).map(number) : number(value);
}

function parseCsv(text) {
  const [header, ...lines] = text.split(/\r\n?|\n/).filter(line => line.trim());
  requireInput(header, "缺少 CSV 表头");
  const keys = cells(header);
  requireInput(new Set(keys).size === keys.length && keys.every(key => fields.has(key)),
    "CSV 表头有重复或未知字段，请核对单位与字段表");
  return lines.map((line, index) => {
    const values = cells(line);
    requireInput(values.length === keys.length, "CSV 第 " + (index + 1) + " 条记录列数有误");
    return Object.fromEntries(keys.map((key, i) => [key, fromCsv(key, values[i])]));
  });
}

function validate(row, i) {
  const check = (ok, message) => requireInput(ok, "第 " + (i + 1) + " 条记录，" + message);
  check(row && typeof row === "object" && !Array.isArray(row), "格式必须是对象");
  check(Object.keys(row).every(key => fields.has(key)), "字段未知，请核对单位和字段表");
  for (const key of labels) {
    const value = row[key];
    check(typeof value === "string" && value.trim() && !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(value),
      key + " 必须是非空单行文字");
  }
  check(Object.hasOwn(scenes, row.scene), "场景必须为 " + Object.keys(scenes).join("、"));
  for (const key of flags) check(typeof row[key] === "boolean", key + " 必须是 true 或 false");
  check(row.scene !== "cold-start" || !row.warmed, "冷启动的 warmed 必须是 false");
  const frames = row.frameMs ?? [];
  check(Array.isArray(frames) && frames.every(ms => Number.isFinite(ms) && ms >= 0),
    "frameMs 必须是非负的毫秒数列表");
  check(row.sampleCount == null || row.sampleCount === frames.length, "sampleCount 与实收帧数不符");
  for (const key of ["peakRssBytes", "installBytes"]) {
    const value = row[key];
    check(value == null || (Number.isSafeInteger(value) && value >= 0), key + " 必须是非负安全整数字节数");
  }
}

export function parseSamples(text, format) {
  requireInput(format === ".json" || format === ".csv", "请使用 .json 或 .csv 后缀");
  const source = text.replace(/^\uFEFF/, "");
  let data;
  if (format === ".csv") data = parseCsv(source);
  else {
    try { data = JSON.parse(source); }
    catch { throw new InputError("JSON 格式有误"); }
  }
  requireInput(Array.isArray(data) && data.length, "需要至少一条采样记录");
  data.forEach(validate);
  if (format === ".json") {
    // Only flat row objects remain. A second key with the same name would silently
    // discard a measurement or relabel a simulation as a real run.
    let count = data.reduce((sum, row) => sum + Object.keys(row).length, 0);
    for (const [token] of source.matchAll(/"(?:[^"\\]|\\.)*"|:/g)) if (token === ":") count--;
    requireInput(count === 0, "JSON 含重复字段，请核对采样标记和数值");
  }
  return data;
}

function statistics({frames, ...group}) {
  frames.sort((a, b) => a - b);
  const n = frames.length;
  const lo = frames[Math.floor((n - 1) / 2)], hi = frames[Math.floor(n / 2)];
  return {
    ...group,
    sampleCount: n || null,
    medianMs: n ? lo + (hi - lo) / 2 : null,
    p95Ms: n ? frames[Math.ceil(95 * n / 100) - 1] : null,
    maxFrameMs: n ? frames[n - 1] : null
  };
}

// Pool raw frame times, never per-run percentiles. Missing runs do not add zeros.
export function summarize(rows) {
  const groups = new Map();
  for (const row of rows) {
    const key = JSON.stringify(dimensions.map(k => row[k]));
    if (!groups.has(key)) groups.set(key, {
      ...Object.fromEntries(dimensions.map(k => [k, row[k]])),
      runs: 0, frameRuns: 0, rssRuns: 0, installRuns: 0,
      frames: [], peakRssBytes: null, installBytes: null
    });
    const group = groups.get(key);
    group.runs++;
    if (row.frameMs?.length) {
      group.frameRuns++;
      for (const ms of row.frameMs) group.frames.push(ms);
    }
    for (const [metric, count] of [["peakRssBytes", "rssRuns"], ["installBytes", "installRuns"]]) {
      if (row[metric] == null) continue;
      group[count]++;
      group[metric] = group[metric] == null ? row[metric] : Math.max(group[metric], row[metric]);
    }
  }
  return [...groups.keys()].sort().map(key => statistics(groups.get(key)));
}

const ms = value => value == null ? "未测" : Number(value.toPrecision(12)) + " ms";
const bytes = value => value == null ? "未测" : value + " B (" + (value / 1048576).toFixed(2) + " MiB)";
function render(g) {
  const coverage = count => "（" + count + "/" + g.runs + " 次）";
  return [
    [g.simulated ? "【模拟】" : "【实测】", g.version, g.platform, g.runtime, g.deviceTier,
      scenes[g.scene], g.warmed ? "已预热" : "未预热"].join(" · "),
    "  帧" + coverage(g.frameRuns) + " 样本 " + (g.sampleCount ?? "未测") +
      "  中位数 " + ms(g.medianMs) + "  P95 " + ms(g.p95Ms) + "  峰值 " + ms(g.maxFrameMs),
    "  常驻内存峰值" + coverage(g.rssRuns) + " " + bytes(g.peakRssBytes) +
      "  安装体积最大值" + coverage(g.installRuns) + " " + bytes(g.installBytes)
  ].join("\n");
}

function read(path, i) {
  try {
    const text = new TextDecoder("utf-8", {fatal: true}).decode(readFileSync(path));
    return parseSamples(text, extname(path).toLowerCase());
  } catch (error) {
    const message = error instanceof InputError ? error.message : "无法读取，请提供本地 UTF-8 文件";
    throw new InputError("文件 " + (i + 1) + "，" + message);
  }
}

if (import.meta.main) {
  try {
    const {values, positionals} = parseArgs({allowPositionals: true, options: {
      help: {type: "boolean", short: "h"}, json: {type: "boolean"}
    }});
    if (values.help) console.log(usage);
    else {
      requireInput(positionals.length, usage);
      const groups = summarize(positionals.flatMap(read));
      console.log(values.json ? JSON.stringify(groups, null, 2) : groups.map(render).join("\n\n"));
    }
  } catch (error) {
    console.error(error instanceof InputError ? error.message : "无法生成报告，请运行 --help 检查参数");
    process.exitCode = 1;
  }
}
