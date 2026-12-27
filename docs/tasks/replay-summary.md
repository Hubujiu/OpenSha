# 身份局回放摘要

**已合入** · [#9](https://github.com/Hubujiu/OpenSha/pull/9) · Hubujiu / Codex 认领 `collab/replay-summary`。见[使用示例与复验命令](../../tools/replay-summary/README.md)和[自动化测试](../../tools/replay-summary/index.test.mjs)。

做一个只读的本地命令行工具。玩家给它一份身份局存档，它输出适合分享的进度摘要。存档内容只能在本地处理。

## 交付与验收

- 用 [identity](../../standard/identity.ts) 重建标准身份配置，覆盖四至八人和八人双内。用 [restore](../../engine/index.ts) 验证原始操作，不接受自定义代码、快照或外部规则包。
- 展示配置、当前轮次、已提交步数和是否终局。需要展示座位信息时只取 [perspective](../../engine/view.ts) 的公开部分。默认不输出种子、牌序、身份、手牌、原始操作、候选项或私有事件。
- 测试用当前分支的 `newMatch`、`submit`、`encode` 动态生成合法样例。用例至少覆盖未完成、已完成、双内、非法操作、截断输入和文件未被修改。使用引擎当前支持的版本，避免在工具中再写一份存档解析器。
- 错误返回非零退出码，错误信息不回显原始文件。提供本地使用示例和输入大小上限。

## 工作范围

实现、测试、样例及用法说明放在 `tools/replay-summary/`。使用 Node 24 和仓库现有依赖，生成报告可放在忽略目录 `.nsh/replay-summary/`。无需合入其他开发分支。保留共享入口、工作流、依赖锁、生成文件和游戏资源原状。

建议把命令入口命名为 `index.mjs`，将下列命令作为交付时的验收入口。

```sh
node tools/replay-summary/index.mjs --help
node --test tools/replay-summary/index.test.mjs
node tools/ci.mjs code
```

完成后按 [AGENTS.md](../../AGENTS.md) 用 `gh` 向 `main` 发起单独 PR，附复现命令和测试结果，等待 OpenSha CI。
