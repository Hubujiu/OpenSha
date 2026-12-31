# OpenSha · 江山弈

[![OpenSha CI](https://github.com/Hubujiu/OpenSha/actions/workflows/ci.yml/badge.svg)](https://github.com/Hubujiu/OpenSha/actions/workflows/ci.yml)

**本地五人身份局。你控制一席，另外四席由本机 AI 控制。** 当前开放 10 个武将版本、12 个初始技能。标准包和军争包合计 161 张实体牌，覆盖 44 种牌面。主公、忠臣和内奸各一人，反贼两人。

[武将准入与待办](docs/roster.md) · [当前范围](docs/mvp-status.md) · [规则与恢复](docs/unified/identity-layouts.md) · [验证](docs/ci.md) · [历史提交](docs/consolidation/README.md)

## 开始游戏

从 [OpenSha CI](https://github.com/Hubujiu/OpenSha/actions/workflows/ci.yml) 选择通过检查的代码构建。登录 GitHub 后可在 Artifacts 中下载试玩包。保留期 14 天。核实包内 `build.json` 的源码树、版本键和牌数，旧构建可能采用不同的名单。

- **Windows** 使用 `opensha-five-player-windows`。完整解压，保留旁边的 `nsh` 目录，打开 `OpenSha.exe`。
- **Web** 使用 `opensha-five-player-web`。解压后在该目录执行 `python -m http.server 8080`，访问 <http://localhost:8080/>。
- **源码** 使用 `opensha-five-player-source`。也可以从 `main` 检出仓库，安装 [NSH 0.9.0](https://nsh.dev/versions/v0.9.0/docs/installation/)，在根目录执行 `nsh run App.tsx`。

在大厅中选择「开始选将」或「指定武将」。随机开局由主公先选，主公和反贼各看到 3 个候选，忠臣 4 人，内奸 5 人。已选武将从后续候选中移除。指定武将保留身份分配和洗牌结果。

点击手牌、选择合法目标并确认。响应、转化和支付按当前窗口完成。牌桌提供记录、托管、接管和返回大厅。发牌后自动保存，结束时清除本局。**旧版存档留在原存储位置，需使用对应旧版本继续。** 新版不会用缩小后的名单重放旧局。

## 规则范围

产品使用一份[武将准入表](docs/roster.md)。随机选将、指定选将、AI、图鉴、存档和打包都从同一份已核对名单取数。有争议或缺少完整对照的版本整组暂缓。安装目录保留旧版本的规则、测试和证据，便于还原历史对局。

行为参照 [Noname 固定版本](https://github.com/libnoname/noname/tree/15c898ce02fef4fe9c0da7aba7b2e6dd3b255b29/apps/core) 的普通本地五人身份局。验证工具比对角色与技能、牌面及张数、判定、选将和结算。覆盖范围及限制见[对照说明](docs/mvp-status.md)。游戏独立运行，无需连接外部规则服务。

## 开发与验证

以 `main` 为唯一长期分支。改动在短期分支上提交，经 PR 和 **OpenSha CI** 后合入并移除分支。安装 Node.js 24、NSH 0.9.0 和 Lean 4.19.0 后，按[环境说明](docs/ci.md)准备依赖。

```sh
node tools/roster/index.mjs --check
node tools/skill-materials/installed.mjs --require-aligned
node --test tools/roster/release.test.mjs tools/roster/play.test.mjs
node tools/ci.mjs code proof art
```

- [界面](ui/)和 [AI](engine/bot.ts)使用座位视图，由引擎生成合法动作。主界面仅开放本地五人身份局。
- [场景工厂](standard/five-seat-table.ts)复用同一套开局与事务提交逻辑。产品和历史回归分别注入已审核目录与历史安装目录。
- [Lean](formal/)验证状态、选择与命令，独立重建开局。规则导出用 `node tools/verify.mjs --generate`。详见[维护说明](HANDOFF.md)与[引擎验证记录](docs/unified/README.md)。

## 许可

项目代码、构建脚本和 Lean 源码采用 [GPL-3.0-only](LICENSE)。此前以 MIT 发布的材料保留 [MIT 许可](LICENSES/MIT.txt)。原创美术和音效许可见 [CC BY 4.0](LICENSES/CC-BY-4.0.txt) 与 [ASSETS.md](ASSETS.md)，第三方素材按各自记录处理。
