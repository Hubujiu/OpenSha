# 身份局回放摘要

在仓库根目录使用 Node 24.22.3 运行。输入由游戏写出的本地五人身份局 v4 存档。无需安装额外依赖。

```sh
node tools/replay-summary/index.mjs "./我的存档.json"
node tools/replay-summary/index.mjs --json "./我的存档.json"
```

下面的示例在选将过程中已提交一步。默认输出可直接分享，请保留原档在本机。

```text
5 人身份局 · 准备开局 · 已提交 1 步 · 未终局
```

```json
{"players":5,"round":0,"steps":1,"finished":false}
```

- `players` 表示开局人数，当前只支持 5 人。
- `round` 是当前轮次，选将阶段为 0。额外回合按引擎实际轮次计数。`steps` 是已提交操作数，含选将、选择和响应。`finished` 仅表示是否终局。
- 验档调用[产品恢复入口](../../ui/session.ts)与[引擎](../../engine/match.ts)逐步重放。旧版存档、其他模式、测试武将池、缺失字段、非规范动作、额外快照或规则不匹配都会被拒绝。验算不证明存档来源。
- 输入为本机 UTF-8 JSON 普通文件，最多 **12,000,000 字节**，引擎最多接受 50,000 步。超限、无法读取、解码失败或重放失败时只向标准错误写入提示，退出码为 1。参数错误返回 2。成功及 `--help` 返回 0。文件名以 `-` 开头时，在路径前加 `--`。
- 工具只读输入，不上传、不生成报告文件。输出不含文件名、种子、牌序、玩家身份、手牌、操作内容、候选项、事件或胜者。请勿将输出重定向到输入路径，命令行会在运行前清空目标文件。

## 复验

```sh
node tools/replay-summary/index.mjs --help
node --test tools/replay-summary/index.test.mjs
node tools/ci.mjs code
```

测试现场生成对局和异常输入，临时文件仅放在忽略目录 `.nsh/replay-summary/`，测试结束后清理。最后一条命令还需要[项目工具链](../../docs/ci.md)。
