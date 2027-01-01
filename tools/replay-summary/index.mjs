import { closeSync, constants, fstatSync, openSync, readSync } from "node:fs";

const limit = 12_000_000;
const usage = `用法  node tools/replay-summary/index.mjs [--json] [--] 存档路径
      node tools/replay-summary/index.mjs --help

在本机只读验算当前版本的五人身份局存档。
输入为 UTF-8 JSON 普通文件，最多 12,000,000 字节。
只输出配置、轮次、已提交步数和是否终局。--json 输出 JSON。
请选择本地文件。仅分享摘要，勿上传原始存档。`;

class InputError extends Error {}
const tooLarge = "存档大小超过 12,000,000 字节。";

function readLocal(path) {
  // Open once, then bound reads on the same handle even if the file grows.
  const fd = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile()) throw new InputError("请选择普通存档文件。");
    if (stat.size > limit) throw new InputError(tooLarge);
    const buf = Buffer.allocUnsafe(stat.size + 1);
    let used = 0;
    while (used < buf.length) {
      const n = readSync(fd, buf, used, buf.length - used);
      if (!n) break;
      used += n;
    }
    if (used !== stat.size) throw new InputError("读取时存档大小改变，请重试。");
    return new TextDecoder("utf-8", { fatal: true }).decode(buf.subarray(0, used));
  } finally {
    closeSync(fd);
  }
}

export async function summarize(text) {
  if (Buffer.byteLength(text) > limit) throw new InputError(tooLarge);
  try {
    // The CLI uses the same admission boundary and replay checks as the app.
    const { load } = await import("../../ui/session.ts");
    const { state } = load(text);
    // Do not serialize a player perspective. Even that contains a private hand.
    return {
      players: state.scenario.seats.length,
      round: state.turn.round,
      steps: state.revision,
      finished: state.result !== null,
    };
  } catch {
    // JSON and engine errors may include private values from the input.
    throw new InputError("无法验算，请核对存档是否完整、配置是否为五人身份局以及规则版本是否匹配。");
  }
}

function describe({ players, round, steps, finished }) {
  const progress = round === 0 ? "准备开局" : `第 ${round} 轮`;
  return `${players} 人身份局 · ${progress} · 已提交 ${steps} 步 · ${finished ? "已终局" : "未终局"}`;
}

async function main(args) {
  if (args.length === 1 && ["-h", "--help"].includes(args[0])) return console.log(usage);
  const json = args[0] === "--json";
  if (json) args.shift();
  const literal = args[0] === "--";
  if (literal) args.shift();
  if (args.length !== 1 || !args[0] || (!literal && args[0].startsWith("-"))) {
    console.error(usage);
    process.exitCode = 2;
    return;
  }
  try {
    const summary = await summarize(readLocal(args[0]));
    console.log(json ? JSON.stringify(summary) : describe(summary));
  } catch (error) {
    console.error(error instanceof InputError ? error.message : "无法读取存档，请检查本地文件、读取权限和 UTF-8 编码。");
    process.exitCode = 1;
  }
}

if (import.meta.main) await main(process.argv.slice(2));
