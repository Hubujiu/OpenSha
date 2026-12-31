# 身份局回放摘要

在仓库根目录使用 Node 24.22.3 运行。指定游戏用 `encode` 写出的本地身份局存档，无需安装额外依赖。

```sh
node tools/replay-summary/index.mjs "./我的存档.json"
node tools/replay-summary/index.mjs --json "./我的存档.json"
```

示例为八人双内选将过程中已提交一步的存档。默认输出可直接分享。请保留原档在本机。

```text
8 人双内身份局 · 准备开局 · 已提交 1 步 · 未终局
```

```json
{"players":8,"doubleSpy":true,"round":0,"steps":1,"finished":false}
```

- `players` 和 `doubleSpy` 表示开局人数和是否采用双内配置。支持五人统一池及其有序子集、前一代五人池、历史试点和组合、标准 4 至 8 人身份局及 8 人双内。
- `round` 是当前轮次，选将阶段为 0。额外回合按引擎实际轮次计数。`steps` 是已提交操作数，含选将、选择和响应。`finished` 仅表示是否终局。
- 每份存档从[统一身份配置](../../standard/unified-identity.ts)重建，交给引擎的 [restore](../../engine/match.ts) 逐步验算。兼容 v3 和引擎支持的标准 v1、v2 旧档。v1 不含规则签名，只能按本地标准规则重放。工具只按内置规则验算，启用本地覆盖时拒绝统一池存档、不接受局面快照，也不推断存档来源或作者。
- 输入为本机 UTF-8 JSON 普通文件，最多 **12,000,000 字节**，引擎最多接受 50,000 步。超限、无法读取、解码失败或重放失败时只向标准错误写入提示，退出码为 1。参数错误返回 2。成功及 `--help` 返回 0。文件名以 `-` 开头时，在路径前加 `--`。
- 工具只读输入，不上传、不生成报告文件。输出不含文件名、种子、牌序、玩家身份、手牌、操作内容、候选项、事件或胜者。请勿将输出重定向到输入路径，命令行会在运行前清空目标文件。

## 复验

```sh
node tools/replay-summary/index.mjs --help
node --test tools/replay-summary/index.test.mjs
node tools/ci.mjs code
```

测试现场生成对局和异常输入，临时文件仅放在忽略目录 `.nsh/replay-summary/`，测试结束后清理。最后一条命令还需要[项目工具链](../../docs/ci.md)。
