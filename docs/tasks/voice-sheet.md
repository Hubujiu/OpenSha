# 非装备牌配音清单与授权校验工具

要录武将技能、衍生技、出场或阵亡等语音，请接手 [逐将技能与情境语音制作任务](https://github.com/Hubujiu/OpenSha/blob/collab/hero-voices/docs/tasks/hero-voices.md)。该组按图鉴逐将、逐版制作台本、字幕与录音。这里负责非装备牌的配音清单，可以使用模拟记录独立验证。

**已合入** · [#11](https://github.com/Hubujiu/OpenSha/pull/11) · 任务分支 `collab/voice-sheet` 源自 [main 的 bd7d310](https://github.com/Hubujiu/OpenSha/commit/bd7d3105ff3ea439def2ccb6c0c443714a705758)。

[工具用法](../../tools/voice-sheet/README.md) · [虚构录入示例](../../tools/voice-sheet/example.json) · [自动测试](../../tools/voice-sheet/index.test.mjs)

制作一个离线清单工具，让配音负责人能看到各牌面是否已经准备好授权文案和录音。此分支只做生成清单、校验、录入示例及测试。

## 交付与验收

- 只读 [standard/pack.ts](../../standard/pack.ts) 的牌面名称和类别。按牌名去重，保留火杀、雷杀等独立牌面，输出稳定的 UTF-8 表格或 JSON。当前基线有 162 张实体牌、45 种牌面，其中基本牌 6 种、普通锦囊 12 种、延时牌 3 种，另有 24 种装备。
- 先聚焦 21 种非装备牌面。每行提供牌名、类别、候选短句、读音提示、授权状态、来源记录与验收状态。缺少凭据时保留待核状态。允许已填写清单再次生成而不丢人工备注。
- 测试至少覆盖重复、未知、缺项、无记录却标为已授权和重复生成。使用虚构的测试标识，样表不填真实个人信息。
- 不联系配音人，不录制音频，不模仿真人，不提交声线、母带或授权文件。游戏内现有声音和静音逻辑保持原样。

## 工作范围

实现、测试、样例及用法说明放在 `tools/voice-sheet/`。使用 Node 24 和仓库现有依赖，生成报告可放在忽略目录 `.nsh/voice-sheet/`。无需合入其他开发分支。保留共享入口、工作流、依赖锁、生成文件和游戏资源原状。

建议把命令入口命名为 `index.mjs`，将下列命令作为交付时的验收入口。

```sh
node tools/voice-sheet/index.mjs --help
node --test tools/voice-sheet/index.test.mjs
node tools/ci.mjs code
```

完成后按 [AGENTS.md](../../AGENTS.md) 用 `gh` 向 `main` 发起单独 PR，附复现命令和测试结果，等待 OpenSha CI。
