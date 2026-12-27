import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { reconcile } from "./sheet.mjs";

const usage = `用法（Node 24）
  node tools/voice-sheet/index.mjs generate [旧清单.json] [--out 新清单.json]
  node tools/voice-sheet/index.mjs check 清单.json
  node tools/voice-sheet/index.mjs --help

generate 按本地牌表补齐非装备牌面，保留原表的文案、授权和备注。
默认将 UTF-8 JSON 输出到标准输出。--out 只创建新文件，不覆盖旧文件。
check 校验完整性并汇总登记进度，不核实凭据真伪。`;

function readRows(file) {
  let bytes;
  try { bytes = readFileSync(file); }
  catch { throw Error("无法读取清单，请检查文件路径和权限"); }
  let source, rows, count = 0;
  try {
    source = new TextDecoder("utf-8", {fatal: true}).decode(bytes);
    rows = JSON.parse(source, (_, value) => {
      if (value && typeof value === "object" && !Array.isArray(value)) count += Object.keys(value).length;
      return value;
    });
  } catch { throw Error("清单须为有效的 UTF-8 JSON"); }
  // JSON.parse keeps the last duplicate key. Count delimiters outside quoted notes.
  for (const [token] of source.matchAll(/"(?:[^"\\]|\\.)*"|:/g)) if (token === ":") count--;
  if (count !== 0) throw Error("清单含重复字段，请先合并人工记录");
  return rows;
}

function main() {
  const {positionals, values} = parseArgs({allowPositionals: true, options: {
    help: {type: "boolean", short: "h"}, out: {type: "string"},
  }});
  if (values.help) return console.log(usage);
  const [command, file] = positionals;
  const generate = command === "generate";
  const check = command === "check" && file && values.out === undefined;
  if ((!generate && !check) || positionals.length > 2 || file === "" || values.out === "") throw Error(usage);
  const rows = reconcile(file ? readRows(file) : [], {fillMissing: generate});
  if (generate) {
    const json = JSON.stringify(rows, null, 2) + "\n";
    if (!values.out) return process.stdout.write(json);
    try { writeFileSync(values.out, json, {flag: "wx"}); }
    catch (error) {
      if (error.code === "EEXIST") throw Error("输出文件已存在，请另选新文件");
      throw Error("无法写入清单，请检查目录和权限");
    }
    return;
  }
  const count = test => rows.filter(test).length;
  console.log(`清单校验通过，共 ${rows.length} 种非装备牌面`);
  console.log("文案已授权", count(row => row.文案.授权状态 === "已授权"));
  console.log("已登记录音", count(row => row.录音.录音编号.trim()));
  console.log("录音已授权", count(row => row.录音.授权状态 === "已授权"));
  console.log("验收通过", count(row => row.验收状态 === "通过"));
}

try { main(); }
catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
