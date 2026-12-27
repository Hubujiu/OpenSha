# 实机性能采样与报告

**已合入** · [#12](https://github.com/Hubujiu/OpenSha/pull/12) · Hubujiu / Codex · `collab/device-report` · [采样步骤与工具](../../tools/device-report/README.md)

为实机测试者提供一页采样步骤、结构化输入样例和一个离线汇总命令。能分别比较构建版本、设备和运行环境，帮助定位慢帧与内存峰值。

## 交付与验收

- 区分冷启动、首次进入牌桌、连续出牌及退回大厅。记录版本、平台、设备档位、场景、是否预热、样本数、帧时长（毫秒）、峰值常驻内存与安装体积（字节）。不收集账号或设备序列号。
- 读取本地 JSON 或 CSV，按版本、平台和场景分组。输出中位数、P95、样本数及峰值，写明百分位算法和换算口径。缺失值显示未测，不能当作零。
- 测试至少覆盖单样本、长尾、跨平台不混算、单位错误、负数和缺失字段。人造样本必须标明模拟，不作为性能结论。
- 采样流程可参考 [README](../../README.md) 的打包与平台测试。工具可单独运行，不在游戏内增加埋点，不要求安装额外测试应用或上传设备数据。

## 工作范围

实现、测试、样例及用法说明放在 `tools/device-report/`。使用 Node 24 和仓库现有依赖，生成报告可放在忽略目录 `.nsh/device-report/`。无需合入其他开发分支。保留共享入口、工作流、依赖锁、生成文件和游戏资源原状。

以下命令用于验收。两份样例为模拟数据，实机结论需另行采集。

```sh
node tools/device-report/index.mjs --help
node tools/device-report/index.mjs tools/device-report/simulated.json tools/device-report/simulated.csv
node --test tools/device-report/index.test.mjs
node tools/ci.mjs code
```

完成后按 [AGENTS.md](../../AGENTS.md) 用 `gh` 向 `main` 发起单独 PR，附复现命令和测试结果，等待 OpenSha CI。
