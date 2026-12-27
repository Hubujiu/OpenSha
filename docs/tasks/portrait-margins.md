# 透明立绘留白检查工具

要画武将，请接手 [逐将立绘制作任务](https://github.com/Hubujiu/OpenSha/blob/collab/hero-portraits/docs/tasks/hero-portraits.md)。该组按图鉴逐将、逐版交付人物母稿、分层和卡位预览。这里负责透明图留白检查，使用合成测试图即可独立验证。

**待接手** · `collab/portrait-margins` · 从 [main 的 bd7d310](https://github.com/Hubujiu/OpenSha/commit/bd7d3105ff3ea439def2ccb6c0c443714a705758) 独立分出，可直接开工。该分支起始提交仅包含本任务说明。

为美术同事做一个可在不同平台运行的只读检查命令。输入一个或多个带透明通道的 PNG，输出每张图的四边余量及最窄一边。先读仓库的 [opensha-art](../../.agents/skills/opensha-art/SKILL.md)。

## 交付与验收

- 复用 [tools/art](../../tools/art/package.json) 的 Sharp。默认把 Alpha 不低于 128 的像素计入主体，边距按左、右各除以原图宽度，上、下各除以原图高度。用未舍入值判定，四边均达到 3% 为通过，任一边为零单独标明触边。
- 全透明、无 Alpha、不可解码和普通留白不足应能区分。提供可读表格与 JSON 输出，列出阈值、像素数、比例与文件名。
- 在测试中生成小图，覆盖恰好 3%、少一个像素、127 与 128 的差别、四向触边和异常输入。可用 [夏侯惇母稿](../../style-review/masters/xiahou.png) 试读。
- 不改图、不裁切、不上传，不自动更新第五稿基准。这里只量几何边界，画风、手势、权利仍需人工审阅。

## 工作范围

实现、测试、样例及用法说明放在 `tools/art/margins/`。使用 Node 24 和仓库现有依赖，生成报告可放在忽略目录 `.nsh/portrait-margins/`。无需合入其他开发分支。保留共享入口、工作流、依赖锁、生成文件和游戏资源原状。

建议把命令入口命名为 `index.mjs`，将下列命令作为交付时的验收入口。

```sh
pnpm --dir tools/art install --frozen-lockfile --ignore-scripts
node tools/art/margins/index.mjs --help
node --test tools/art/margins/index.test.mjs
node tools/ci.mjs art
```

完成后按 [AGENTS.md](../../AGENTS.md) 用 `gh` 向 `main` 发起单独 PR，附复现命令和测试结果，等待 OpenSha CI。
