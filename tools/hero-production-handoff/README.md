# 独立武将生产候选交接（非验收门禁）

#41 `hero-acceptance` 是唯一正式逐版验收，#41 `hero-matrix` 是全局工单盘点；#70 `hero-rework` 从独立正式门禁或真实共享集成试点生成返工队列。它的历史试点索引只接受 `integration/ranked/<versionKey>.json` 并验证候选至签收提交的 Git 祖先关系。与之不同，生产者在隔离基线制作的可移植补丁不是共享候选，不能伪造候选提交、正式签收、播放器证据或许可。

这个只读交接适配器补充唯一缺口：从固定 Git 对象一次取逐版生产交付、补丁、已报告测试、可用结构化真局摘要和媒体缺口，输出独立 I 消费清单。不是替代矩阵或返工门禁，输出 `accepted:false` 与 `formalComplete:0`，schema 明确不同，不可传给正式 gate 或 pilot-index。Git blob、原始字节 SHA-256 与版本、基线、独立测试路径绑定；不读取具体私有轨迹、录音或母图，不执行调度、重绘、播放、提交候选或规则测试。候选 tree 与测试结果依然是**生产者已报告**，不是适配器重新证明。

## 实例（Node 24、Git，无依赖）

先在授权 checkout 获取固定 Git 对象，不能把新 HEAD 自动替代旧固定证据：

```sh
git fetch origin 256b495a24452823b34425c40dd9498a6971a438 a869c8c4a4686a2a5f13f607f5e65cc2cb94a317
node --test tools/hero-production-handoff/index.test.mjs
node tools/hero-production-handoff/index.mjs --root /path/to/checkout --manifest tools/hero-production-handoff/h4b-03.json > production-handoff.json
```

该实例专门适配 #67 H4B-03 的现有 delivery.integration_candidate 格式。不要从其它异构记录猜测缺失字段；如其生产回执已可被矩阵直接解析则优先用现有矩阵。

只读执行的实际输出：谋甄姬原补丁（MD回执三局1077步；无单独JSON，保持 report-only）、另加隐私补丁后完整复验未完成；谋夏侯渊结构化摘要4局1102步；谋曹操4局873步。三个版本正式通过0，三个均未进入共享I。五个真实对象测试含错误补丁 SHA、错误回放 SHA、重复版本、错误测试路径负控。未启动重型 Lean；生产者原测试证据见固定报告。输出不包含台词正文、肖像、音频、对局私有内容。

## I / #70 的消费顺序

1. 读输出 `rows[]`，保留各自 `baseline`, `patch.path`, `patch.sha256`, `reportedTree`, `followup`, `reproduce`；独立三份均从 I30 基线制作，**不能把它们顺序累加**。若需冷重建，只在独立 worktree 固定该基线，先 `git show <productionCommit>:<patch.path> | git -C <scratch> apply --check`，再实际应用；甄姬原补丁之后单独应用隐私修正。按当前 I 目标树人工移植并重新验收，不自动覆盖共享文件。
2. 运行 `reproduce.test`、`reproduce.replay`、`reproduce.full`（真实生成表、全量 code/proof），按当前真实集成 commit 重新保存每将技能事件、真实终局、恢复、Lean 及逐项缺口。旧生产 patch tree 不等同当前 I SHA；旧摘要中的局数不替代新候选验收。
3. I 写现有、准确的 `docs/tasks/hero-bundles/integration/<versionKey>.json`，包含真实候选与回执提交（祖先关系可查）、`accepted:false`。随后复用 #70 原 `--pilot-index` 命令和正式 #41 实例；不得把本适配器导出的 JSON 重命名为签收或从生产端自动批准。立绘、录音、实际播放与版本资格都仍须独立验收。

测试依赖固定公开 Git 文本对象，不依赖用户私有媒体。若 CI checkout 不包含固定生产对象，先按上方明确 fetch 的方式获取。此适配器不更改 CI 默认计划，也不启动工具链重编译。
