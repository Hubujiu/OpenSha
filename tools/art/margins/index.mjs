import {parseArgs} from "node:util";
import {checkAlpha, DEFAULT_ALPHA, measurePng, MIN_PERCENT} from "./measure.mjs";

export {measurePng, measureRgba} from "./measure.mjs";

const help = `用法  node tools/art/margins/index.mjs [--json] [--alpha N] [--] 文件.png [更多文件.png ...]

只读检查透明 PNG。Alpha ≥ N 的像素计入主体。左右按宽度、上下按高度计算。
四边均达到 ${MIN_PERCENT}% 为 pass，留白不足为 tight，任一侧为零为 touching。
默认表格列出各边像素数和百分比，Narrowest 按比例列出所有并列最窄边。
Corners 按左上、右上、左下、右下列出8 位 Alpha 值，供目检。

  --alpha N   1 到 255 的整数，默认 ${DEFAULT_ALPHA}
  --json      输出包含原始比例的 JSON
  --          后续参数均视为路径
  -h, --help  显示帮助

退出码  0 全部通过或显示帮助，1 有图未通过或无法检查，2 命令行用法错误。`;

function cell(margin) {
  if (!margin) return "-";
  const percent = margin.ratio * 100;
  const rounded = percent.toFixed(2);
  // Never display a nonzero gap as touching, or a failing gap as passing.
  const label = percent > 0 && rounded === "0.00" ? "<0.01" :
    percent < MIN_PERCENT && Number(rounded) === MIN_PERCENT ? "<" + MIN_PERCENT : rounded;
  return `${margin.pixels}px ${label}%`;
}

function table({alphaThreshold, results}) {
  const rows = [["Status", "Size", "Left", "Top", "Right", "Bottom", "Narrowest", "Touching", "Corners", "File"]];
  for (const {status, width, height, margins, narrowest, touching, cornerAlpha, file, error} of results) {
    rows.push([status, width ? `${width}x${height}` : "-",
      ...["left", "top", "right", "bottom"].map(side => cell(margins?.[side])),
      narrowest.join(",") || "-", touching.join(",") || "-",
      cornerAlpha ? Object.values(cornerAlpha).join(",") : "-",
      JSON.stringify(file) + (error ? "  " + JSON.stringify(error) : "")]);
  }
  const widths = rows[0].map((_, i) => Math.max(...rows.map(row => row[i].length)));
  const lines = rows.map(row => row.map((value, i) =>
    i === row.length - 1 ? value : value.padEnd(widths[i])).join("  "));
  return [`主体 Alpha ≥ ${alphaThreshold}/255，四边留白各 ≥ ${MIN_PERCENT}%`, ...lines].join("\n");
}

async function main() {
  let files, alphaThreshold, json;
  try {
    const {values, positionals} = parseArgs({
      options: {json: {type: "boolean"}, alpha: {type: "string"}, help: {type: "boolean", short: "h"}},
      allowPositionals: true,
    });
    if (values.help) {
      console.log(help);
      return 0;
    }
    if (!positionals.length) throw new Error("请至少指定一个 PNG 文件");
    files = positionals;
    json = values.json;
    alphaThreshold = values.alpha === undefined ? DEFAULT_ALPHA : Number(values.alpha);
    checkAlpha(alphaThreshold);
  } catch (error) {
    console.error(error.message + "\n" + help);
    return 2;
  }

  const results = [];
  for (const file of files) {
    results.push({file, ...await measurePng(file, {alphaThreshold})});
  }
  const report = {alphaThreshold, minimumRatio: MIN_PERCENT / 100, results};
  console.log(json ? JSON.stringify(report, null, 2) : table(report));
  return results.every(result => result.status === "pass") ? 0 : 1;
}

if (import.meta.main) process.exitCode = await main();
