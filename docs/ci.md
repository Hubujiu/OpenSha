# 提交与验证

所有更新从最新的 `main` 创建短分支，通过 Pull Request 合并。推送新提交会取消同一分支过时的检查。只有一个必过状态 **OpenSha CI**，由 [工作流](../.github/workflows/ci.yml) 调用与本地相同的脚本。合入受保护的 `main` 后不重复跑同一套检查。CI 不合并 PR。

| 改动 | 执行 |
| --- | --- |
| 新增或替换人物原画、导出图 | `art` 只初筛变更的立绘，自动生成对照图 |
| 只改人物记录 | `art` 核对档案，不重新分析全套立绘 |
| [武将准入表](roster.md)或 `tools/roster/` | `code` 和 `proof` 同时复核版本、行为、五席实战与独立回放 |
| 一般代码与 NSH 界面 | `code` 检查类型、无界面测试、音频和命令行工具 |
| 能力清单与 `docs/unified/` 下的 JSON、JSONL、CSV 和 Markdown | `code` 重建静态清单并核验 [P0 映射](unified/p0/README.md)。`opensha-review` 包含可离线检索的 `p0-map.html` 和完整 `p0-map.json` |
| 回放摘要、配音清单、实机报告 | `code` 包含三套离线工具测试 |
| 透明留白与[立绘对照册](../tools/art/atlas/README.md) | `art` 包含留白、双图输入和版本记录测试 |
| 引擎、规则、牌表、扩展包、形式化源码 | `code` 与 `proof` |
| 仅说明文档 | 只分析改动范围 |
| 画风检查器 | `art` 检查全部已登记立绘 |
| CI 调度、手动全量运行 | 全部三项 |

多类改动取并集。美术任务只安装图像处理依赖，无需 NSH、Lean 或制版字体。PR 不要求界面截图或像素一致。涉及代码的 PR 在常规检查后，还运行一次 Windows 和 Web 五人完整对局：空档开局、真人出牌、冷启动恢复、AI 托管、终局清档与返回大厅。其他模式仅参与独立引擎试验。客户端和验档命令只读取当前五人池的 v4 存档。

## 五人试玩构建

同一个通过检查的代码 PR 会打包并上传三个 Actions artifacts，保留 14 天：

- `opensha-five-player-windows`：解压后双击 `OpenSha.exe`，保留旁边的 `nsh` 目录。
- `opensha-five-player-web`：静态站点，使用本地 HTTP 服务打开。
- `opensha-five-player-source`：完整对应源码 `OpenSha-source.zip` 和构建信息。

每个运行包都带 `PLAY.txt`、项目与素材许可、NSH 许可、`build.json` 和文件摘要。构建信息中的 `saveVersion` 记录可读取的存档格式。核对源码时请比较提交和文件树，PR 工作流通常验证合并结果提交。成功构建是开发试玩交付，不创建 GitHub Release，也不修改项目的正式版本号。

从干净且已提交的工作树本地复现：

```powershell
node tools/package-playable.mjs windows web
```

产物在 `.nsh/playable/`。脚本会拒绝未提交的受跟踪文件改动，避免发布包与记录的源码版本不一致。常规检查与两个平台的完整对局日志在同次运行的 `opensha-review` 中。

Windows 打包显式将 `NSH_RUNTIME` 指向已安装 NSH 0.9.0 的 `runtime/`，使用该版本预编译运行时。NSH 在原生平台检测到 Cargo 时默认可能重新编译框架的 release runner；试玩构建不依赖 CI 机器是否安装 Rust。此配置不跳过游戏检查，也保留 NSH 的正常打包和链接流程。参见[固定版本的查找规则](https://github.com/longbridge/nsh/blob/24aaed6cad66d4456cbaae5145694dd9c1aafae0/crates/nsh-cli/src/runtime.rs)。

## 规则对照

`code` 先检查[准入表](roster.md)与 TypeScript、Lean、素材引用的生成文件，再运行已知反例、固定参考版本和产品边界测试。Web 打包时按文件摘要检查独立立绘、缩略图、牌面和装备报牌音，缺文件和混入暂缓项都会失败。未准入的试编目录只参加独立回归。完整规则验证批次还会独立复算选将、五席混搭、合法命令、恢复和终局，详见[开局验证](unified/identity-layouts.md)。

```sh
node tools/roster/index.mjs --check
node tools/skill-materials/installed.mjs --require-aligned
node --test tools/roster/release.test.mjs tools/roster/play.test.mjs
```

`code` 在界面测试前检查状态写入路径、能力清单和确定性开局和当前回放。修改引擎后，先用 `node tools/ability-inventory/atomic-hosts.mjs` 排查绕过公共操作的写入。确认变更符合预期后，可在本地重新生成受影响的记录。

```sh
node tools/ability-inventory/index.mjs --write
node tools/capability-map/index.mjs --write
node tools/verify-unified-heroes.mjs --write
```

检查 `git diff -- docs/unified`。核对开局选择、步数、结局、合法命令和当前格式的存取结果。若行为发生变化，先定位首个分歧，复验对应规则与反例。CI 只校验已提交的记录。

[参考读取器](../tools/roster/reference.mjs)从固定提交读取 7 个规则文件。每个文件先统一为 LF 并核对 SHA-256。默认需要连接 raw.githubusercontent.com。离线复验可设置 `NONAME_CORE` 指向同一固定提交的 `apps/core` 目录，也可用 `node tools/roster/noname.mjs PATH_TO_APPS_CORE` 单独比对。缺少文件、错误摘要或未覆盖的启用技能都会使检查失败。

`node tools/skill-materials/installed.mjs --require-installed-aligned` 检查历史全目录。只要冲突版本尚未解决就会失败。当前发布门禁 `--require-aligned` 单独核对实际玩家能接触的每版，保留原始冲突证据。

## 本地命令

使用 Node 24、[NSH 0.9.0](https://nsh.dev/versions/v0.9.0/docs/installation/) 和 [Lean 4.19.0](../formal/lean-toolchain)。美术工具用 pnpm 10.32.1。只安装你要运行的检查所需工具。

```powershell
npm ci --prefix tools/ability-inventory --ignore-scripts --no-audit --no-fund
pnpm --dir tools/art install --frozen-lockfile --ignore-scripts
node tools/ci.mjs art
node tools/ci.mjs code
node tools/ci.mjs proof
node tools/ci.mjs
```

最后一行执行全部检查。规则任务运行 [verify.mjs](../tools/verify.mjs)，构建 Lean、审计定理依赖、重新导出并比对生成文件、检验宿主执行和故意篡改的回放。证明的结论和假设见 [formal/README.md](../formal/README.md)。自动检查不会证明所有未来内容都无缺陷。

无界面测试按进程可用的处理器并发运行，最多同时执行 4 个文件。资源紧张的 Linux 环境可用 `taskset` 选择空闲核心，例如 `taskset --cpu-list 0,2 node tools/ci.mjs code`。此设置只影响并发数，保留全部测试和 NSH 的调用时限。

命令行工具的测试日志在 `.nsh/ci/reports/cli-tests.log`，图像工具的测试日志在 `.nsh/ci/reports/art-tests.log`。也可单独运行以下命令。

```sh
node --test tools/replay-summary/index.test.mjs tools/voice-sheet/index.test.mjs tools/device-report/index.test.mjs
node --test tools/art/margins/index.test.mjs tools/art/atlas/index.test.mjs
```

## 新立绘

先按 [Studio 流程](../.agents/skills/opensha-art/references/studio.md#图鉴逐版核对)核对图鉴版别与画面，再将允许接入的立绘送检。CI 不联网查找图鉴原画，不能判定版本、署名或授权。

1. 把无字 2∶3 母稿放在 `style-review/masters/portraits/<id>.png`。在[人物记录](../.agents/skills/opensha-art/references/characters.json)中补充可辨认的脸部、身形、动作与差异。若同时替换游戏内 `art/heroes/` 的导出图，记录对应的 `render` 路径。
2. 运行 `node tools/ci.mjs art`。打开 `.nsh/ci/reports/art/` 查看结果。CI 在 `opensha-review` 中提供 Studio 孙尚香疾跑定稿与候选图的并排对照。初筛无需外部图像服务。
3. 用人物记录里的 `contrast` 写清与最相近武将的区别。PR 无需手动贴图或重复填表。看自动生成的对照图，判断画意、人物神态、历史特征与授权。

检查器以 224×336 缩略图统计明暗分布、高饱和色块、陡峭边缘和局部高频残差。单项轻微偏差提示复核，明显异常、两类同时偏离、空白、原画画幅不合适或母稿文件完全相同会失败。裁切图不限制为母稿比例。对照[孙尚香疾跑定稿](../.agents/skills/opensha-art/references/studio-sun.png)和 21 张 Studio 评审样图，在浅色底上测量。定稿的高饱和像素占 14.1%，陡峭边缘占 7.7%，旧水墨阈值会同时误判两项。现以高饱和占比 25%、硬边占比 14.5%、暗部占比 35%、高频残差 6.8 作为单项复核线。保留暗部偏重且高频过强的反例和旧纸牌布局校样。分数不能判断半写实国风、立体感或权利归属。早期已入库的原型贴图通过内容摘要识别，替换后会参与检查。不要把新图加入旧图豁免表。
