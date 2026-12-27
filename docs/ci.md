# 提交与验证

所有更新从最新的 `main` 创建短分支，通过 Pull Request 合并。推送新提交会取消同一分支过时的检查。只有一个必过状态 **OpenSha CI**，由 [工作流](../.github/workflows/ci.yml) 调用与本地相同的脚本。合入受保护的 `main` 后不重复跑同一套检查。CI 不合并 PR。

| 改动 | 执行 |
| --- | --- |
| 新增或替换人物原画、导出图 | `art` 只初筛变更的立绘，自动生成对照图 |
| 只改人物记录 | `art` 核对档案，不重新分析全套立绘 |
| 一般代码与 NSH 界面 | `code` 检查类型、无界面测试、音频和命令行工具 |
| 回放摘要、配音清单、实机报告 | `code` 包含三套离线工具测试 |
| 透明留白与[立绘对照册](../tools/art/atlas/README.md) | `art` 包含留白、双图输入和版本记录测试 |
| 引擎、规则、牌表、扩展包、形式化源码 | `code` 与 `proof` |
| 仅说明文档 | 只分析改动范围 |
| 画风检查器 | `art` 检查全部已登记立绘 |
| CI 调度、手动全量运行 | 全部三项 |

多类改动取并集。美术任务只安装图像处理依赖，无需 NSH、Lean 或制版字体。PR 不要求界面截图、像素一致、多个窗口尺寸或平台打包。样牌制版和 Windows、Web 实机测试仍可本地按需执行。

## 本地命令

使用 Node 24、[NSH 0.9.0](https://nsh.dev/versions/v0.9.0/docs/installation/) 和 [Lean 4.19.0](../formal/lean-toolchain)。美术工具用 pnpm 10.32.1。只安装你要运行的检查所需工具。

```powershell
pnpm --dir tools/art install --frozen-lockfile --ignore-scripts
node tools/ci.mjs art
node tools/ci.mjs code
node tools/ci.mjs proof
node tools/ci.mjs
```

最后一行执行全部检查。规则任务运行 [verify.mjs](../tools/verify.mjs)，构建 Lean、审计定理依赖、重新导出并比对生成文件、检验宿主执行和故意篡改的回放。证明的结论和假设见 [formal/README.md](../formal/README.md)。自动检查不会证明所有未来内容都无缺陷。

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
