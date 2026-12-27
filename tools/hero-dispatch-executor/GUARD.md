# 私有持久日志全scope守门（默认启用）

独立叠加 #74。在 #73 的真实 `journalStep()` 内部，而非仅压力/模拟协调harness，加入**全局目录守门**。每次 `journalStep()`（CLI 和导出函数）先持有同一目录 `.dispatch-global.lock`，扫描整目录全部 scope，再执行原 per-scope锁、状态CAS、fsync、原子rename、封存摘要和释放全局锁。扫描与开启journal不能被两个协调进程争抢。既有两账本、发送提案、release、额度、精确能力、源/占用等规则原样使用。无网络、无真实发单或改账本，唯一外部协调者仍须按原#73合同落实。不宣称 provider 联调或跨分支原子写入。

## 明天真实用法

**固定唯一、专用、持久化私有目录**（例如 `.nsh/dispatch-executor`）用于全部真实 lane/task 的 journal。不能把输入plan、观察、运行输出、模拟日志或其他文件放在此目录；模拟使用另一个专用目录。不要更换/清空目录来绕过阻断，也不要绕过 `journalStep()` 调低层纯 `prepare/advance` 进行真实工作。此守门以同一目录为边界，不能阻止操作者故意改目录、删除证据或直接使用外部工具。

每次开始、回归、额度恢复先只读查看：

```sh
node tools/hero-dispatch-executor/guard.mjs --journal-dir .nsh/dispatch-executor
```

JSON `opensha.dispatch-global-guard/1` 返回 `readyForNewScope`、每个journal的公开taskId、mode、phase、检查结果及下一步；clear=退出0，blocked=退出2。只读报告不创建目录、不改变日志，也不是永久锁许可；真正执行 `node tools/hero-dispatch-executor/index.mjs ... --journal-dir .nsh/dispatch-executor ...` 时再次用全局锁原子检查。被拦的CLI返回 `kind:blocked`、`reason`、`blockers` 与 `externalExecutionAllowed:false`，不创建新scope或发出CAS/send动作。

阻断条件：prepared、roster-cas-pending、roster-confirmed、handoff-cas-pending、claims-confirmed、send-pending、needs-reconciliation全部**非终态**；任一旧journal未封存、摘要不一致、损坏、未知phase、未知目录项、非普通文件、残留局部/全局锁或中断临时文件、无法核证的终态/目录，均拒绝下一组或lane切换。`done`只有确切已确认send回执、双边确认及对应actionID、历史记录和匹配封存时才非阻断；`aborted`还必须存独立核实原行恢复的`abortReceipt`。这次只补保存已存在的 `verified-aborted` 协调证据摘要，不新增远端操作。

恢复唯一阻断scope：使用原plan SHA、claimId、taskId和经可信核实的同一journal原始SHA（不是看到陌生摘要就随意信任），最新两侧/资格/额度观测照旧；`expected-state-sha256` 不可传 `absent`。唯一该scope的非终态或旧封存缺失/不符可以在结构有效、可信当前SHA确切匹配后恢复。一旦存在其他未决scope、未知/损坏状态、锁或无法核实条目，先由协调者检查并处理，不自动切另lane。相同scope旧的已确认`done`可验证后补封存但不发；旧`aborted`无独立abortReceipt则保持待核。旧版本格式/崩溃后两次落盘间隙均不会悄悄放行。任何残留锁、损坏或未知文件须人工确认所有权及真实回执，**绝不自动删除/破锁/重发**。新guard为每个journal增加同名`.guard.json`侧车，绑定精确落盘state SHA、taskId、mode、phase，先记录state、再原子落盘seal，发生进程中断时锁或未核seal必然阻断。侧车是持久完整性检查，不是对真实provider回执或审查身份的密码学认证；目录及可信SHA、原账本回执由唯一协调方保护。

## 验证

```sh
node --test tools/hero-dispatch-executor/guard.test.mjs
node --test tools/hero-dispatch-executor/index.test.mjs tools/hero-dispatch-executor/real.test.mjs
```

实际新Node CLI进程逐步重启：两lane中A第二CAS失败，重启B被拦；A独立修复两侧后仍不能B，待发未知再重启仍阻断；A晚到经核mock回执才释放全局守门，B原旧global blobs仍被#73拒绝，必须fresh replan后B才prepare。另测确认abort、旧封存缺失精确恢复、坏JSON/未知phase/无核实终态/orphan/局部全局锁/中断写/未知文件，以及两个真实并发Node进程竞争空目录只能开启一个journal。现有22项#73回归不降门槛。测试均是本地离线模拟，不提供真实发送或真实账本证据。
