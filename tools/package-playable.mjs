import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { delimiter, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { productHeroCounts } from "../standard/product-heroes.ts";
import { studioRecords } from "../art/studio-records.ts";
import { b01Records } from "../art/b01-records.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
process.chdir(root);
const targets = process.argv.slice(2);
assert.ok(targets.length > 0 && targets.every(t => ["windows", "web"].includes(t)),
  "Usage: node tools/package-playable.mjs windows web");
const git = args => execFileSync("git", args, { encoding: "utf8", windowsHide: true }).trim();
assert.equal(git(["status", "--porcelain", "--untracked-files=no"]), "",
  "Commit the source before building a traceable playable package");
const executable = process.platform === "win32" ? "nsh.exe" : "nsh";
const nsh = (process.env.PATH ?? "").split(delimiter).map(p => join(p, executable)).find(existsSync);
assert.ok(nsh, "Install NSH 0.9.0 and add it to PATH");
const runtime = execFileSync(nsh, ["--version"], { encoding: "utf8" }).trim();
assert.match(runtime, /^nsh 0\.9\.0 \(24aaed6\)$/);
const commit = git(["rev-parse", "HEAD"]), tree = git(["rev-parse", "HEAD^{tree}"]);
const config = JSON.parse(readFileSync("nsh.json", "utf8"));
assert.equal(config.name, "OpenSha");
const out = resolve(".nsh/playable"), source = join(out, "source");
mkdirSync(source, { recursive: true });
execFileSync("git", ["archive", "--format=zip", "--prefix=OpenSha/", "--output=" +
  join(source, "OpenSha-source.zip"), commit], { stdio: "inherit" });
const sourceUrl = "https://github.com/Hubujiu/OpenSha/tree/" + commit;
const base = {
  schema: 2, product: "five-player-local", release: false,
  players: 5, humanPlayers: 1, localBots: 4,
  roles: { lord: 1, loyalist: 1, rebel: 2, renegade: 1 },
  heroVersions: productHeroCounts,
  portraitGallery: { studio: studioRecords.length, b01: b01Records.length,
    total: studioRecords.length + b01Records.length },
  extensionMatchPolicy: "one-human-extension-four-base-bots",
  cards: 162, runtime, commit, tree, sourceUrl,
  runUrl: process.env.GITHUB_RUN_ID
    ? "https://github.com/Hubujiu/OpenSha/actions/runs/" + process.env.GITHUB_RUN_ID : null,
};
const writeJson = (path, data) => writeFileSync(path, JSON.stringify(data, null, 2) + "\n");
writeJson(join(source, "build.json"), { ...base, targets });

function files(dir, prefix = "") {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const name = prefix + entry.name;
    if (entry.isDirectory()) return files(join(dir, entry.name), name + "/");
    const data = readFileSync(join(dir, entry.name));
    return [{ path: name, bytes: data.length, sha256: createHash("sha256").update(data).digest("hex") }];
  });
}

for (const target of new Set(targets)) {
  const environment = { ...process.env };
  if (target === "windows") environment.NSH_RUNTIME = join(dirname(dirname(nsh)), "runtime");
  execFileSync(nsh, ["package", "App.tsx", "--target", target, "--out", join(out, target)],
    { stdio: "inherit", windowsHide: true, timeout: 10 * 60_000, env: environment });
  const app = join(out, target, "OpenSha");
  assert.ok(existsSync(join(app, target === "windows" ? "OpenSha.exe" : "index.html")),
    "Missing packaged entry for " + target);
  if (target === "windows") assert.ok(existsSync(join(app, "nsh", "bundle.nshc")));
  for (const path of ["LICENSE", "LICENSES", "ASSETS.md"]) cpSync(path, join(app, path), { recursive: true });
  cpSync(join(dirname(dirname(nsh)), "LICENSE-APACHE"), join(app, "NSH-LICENSE-APACHE.txt"));
  const start = target === "windows"
    ? "解压整个文件夹，双击 OpenSha.exe。保留旁边的 nsh 目录。无需安装 NSH、Node 或 Lean。"
    : "在本目录运行 python -m http.server 8080，再访问 http://localhost:8080/。使用静态 HTTP 服务，不要直接双击 index.html。";
  writeFileSync(join(app, "PLAY.txt"), [
    "OpenSha 五人身份局 · 开发试玩构建", "", start, "",
    "启动游戏 → 开始选将，或从大厅选择已整合的武将版本。你控制自己的座位，其余四席由本机 AI 操作。",
    "选手牌、选目标后确认；菜单可托管、接管、查看记录、保存并返回。结束后自动清档。",
    "已整合 " + productHeroCounts.base + " 个基础武将版本与 " + productHeroCounts.extended +
      " 个扩展版本，共 " + productHeroCounts.total + " 个选择项；牌堆 162 张。",
    "扩展武将局由你使用所选扩展武将，其他四席使用基础武将 AI。",
    "图鉴 → 立绘可查看 " + studioRecords.length + " 张重绘评审稿和 " + b01Records.length +
      " 张 B01 原创候审稿；各图保留原有来源和使用范围。",
    "当前 MVP 为本地五人身份局；多扩展武将混搭、联网对战和其他模式尚未开放。",
    "这是开发试玩包，不是新的正式发行版；内置旧版本号沿用原项目配置。", "",
    "对应完整源码：同次 Actions 的 opensha-five-player-source 中 OpenSha-source.zip。",
    "源码提交：" + commit, "源码树：" + tree, sourceUrl,
    "项目及素材许可见 LICENSE、LICENSES、ASSETS.md。",
    "NSH 0.9.0： https://github.com/longbridge/nsh/tree/24aaed6cad66d4456cbaae5145694dd9c1aafae0",
  ].join("\n") + "\n");
  writeJson(join(app, "build.json"), { ...base, target });
  writeJson(join(app, "files.json"), files(app).filter(f => f.path !== "files.json"));
  console.log("Playable " + target + ": " + app + " (tree " + tree + ")");
}
