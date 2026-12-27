# 武将生产派单规划器（只读、零依赖、完整页面组）

把 #15 的三批预热队列、最新 roster、#19 handoff、#41 已有模式资格/生产路径，以及协调者的实际占用，合成为确定性 JSON 原子认领提案。它不是执行器：**永不写账本、永不发会话/工单、永不申请或绕过额度、永不代表正式验收**。目前唯一目标是经典身份场与有确证的排位场；预热中排位未确证，故本轮仅提出身份试点。国战、巅峰伴生版同页保留并标 deferred，绝不继承资格或算完成。

## 复用入口

Node 24；先在已有协调仓库获取这三个远端追踪引用，**由消费者在实际使用前刷新**。工具自己无网络、无 Git 写操作。两份解析模块直接复用 #41 固定字节并逐字节验证，无须再检出一份完整 GPU/Lean/游戏仓库。

```sh
git fetch origin +refs/heads/coord/hero-bundles:refs/remotes/origin/coord/hero-bundles +refs/heads/codex/studio-handoff:refs/remotes/origin/codex/studio-handoff +refs/heads/codex/hero-acceptance-gate:refs/remotes/origin/codex/hero-acceptance-gate
# 以下固定输入可重跑已记录的快照；日常使用换成实际最新完整 SHA，并重新采集 occupancy。
mkdir -p .nsh/dispatch-gate
git archive cf89f7466c3b8e28fa99640d2edabdfc5f427911 tools/hero-acceptance/index.mjs tools/hero-matrix/index.mjs | tar -x -C .nsh/dispatch-gate
node tools/hero-dispatch/index.mjs \
  --coord-ref 09523af7da093e94d98c7906faf096faf236aa09 \
  --handoff-ref 4d5a7f8818a6e0cbc9510f2f4c5373bc1a039a8f \
  --gate-ref cf89f7466c3b8e28fa99640d2edabdfc5f427911 \
  --gate-root .nsh/dispatch-gate \
  --occupancy tools/hero-dispatch/occupancy-20261227-2311.json \
  --replay-snapshot > .nsh/dispatch-plan.json
node --test tools/hero-dispatch/index.test.mjs tools/hero-dispatch/real.test.mjs
```

不带 `--replay-snapshot` 时，固定 SHA 必须和本机刚获取的三个 origin 跟踪引用一致；引用不齐或不一致直接退出非零（不会取相似名字替代）。Snapshot replay 是只读审计。上述 gate 字节目录必须存在且匹配参数指定提交。`--simulate` 仅把所选提案标为模拟可用；保留实际 admission 状态且所有 `dispatchable=false`。没有自动发单路径。两种输出的正式验收数均为0。

`occupancy-20261227-2311.json` 是协调确认的真实阶段快照而非实际额度恢复，包含 H1/H2/H3 idle、H4与H4B共享lane在制、P0 failed且不可发送、I/I2及现有I3/I4供给；仅公开PR提交/已知交付页面范围，不含个人会话ID。使用同样格式提供新的 `occupancy`：

- `refs` 精确绑定最新 rosterRef/handoffRef/gateRef；`complete:true` 由协调方确认采集完整；`admission` 是实际 blocked/available/unknown，不从时刻猜测；`capturedAt` 为采集时间，**不能将静态快照复用于新认领**。
- `jobs` 记录已有工作、状态、公开PR精确提交与已知unitKeys，H4B可用 `blocksLane:H4` 占用同一生产线。任何已出现的页面（包括已完成、失败任务的已有产物）不重复派发。运行、暂停、复核、阻塞的工作优先，idle和完成保留原证据，失败不等于可重新发送。#41既有生产路径是额外避重下限，不证明完成。
- `holds` 由独立协调证据明确冻结精确版本（如甘夫人经典版40984出现模式与取得正文冲突），覆盖正面预热标签。不能凭同名或网页正文自行撤销hold。
- `lanes` 每lane设置 `owner`、下一未使用的 `claimState`、`maxGroups`、`maxVersions`。版本数含全部同页非目标版；不足则跳过整组，不截断。既有同lane新批次标签冲突直接失败，不盗用旧标签。

## 消费端合同

`opensha.dispatch-plan/1` 的 `existingWork`、`integrationReview` 和 `reuseSignals` 总是在新候选前，旧供给需核当前共享头再接，不意味着最新I缺48件，也不是重复派任务。`candidates` 是所有足够作预案的页组；`selected` 在配置容量内提出 `claimId` 与完整 `changes`，`deferred` 给出容量/占用原因，`rejected` 给出精确阻塞。每一组选中的 `atomic.versionKeys` 和两侧原始blob、每版本 `changes.roster.expected` / `changes.handoff.expected` 是 CAS 预条件；`next` 是拟议状态，不是已登记状态。消费端必须重新获取当前两侧头与占用，重新核源与版本，当且仅当整个页组仍无占用、协调者确认释放及认领、对应任务正常 admission 才能**另行**原子登记两边全部版本。不能先改半边、先发后登记；已有组命中不可通过本工具重领。拒绝过时revision、半个同页组、重复页组、错lane、保护/已认领、特殊或未知和模式冲突。两边跨分支真实写入的事务/锁协议由后续登记器负责，本文工具不实现。

每个经典版 `acceptance` 明列精确源和分支的真选择、真终局、取消/错席/过期、恢复和 Lean、逐版图层/卡位/授权、原创台词及实际声音触发→开始/结束、隐藏身份静默及独立签收；正式调用 #41 gate，不用合成、样板或缺音替代。Batch02 原格式只有逐页 footer 已核的标记，缺独立 `verifiedWikiRevision` 字段；只保留为待确认的候选（`observedRevision:null`、`sourceRecheckRequired:true`），不假装已做新核验。不同实际revision或独立hold必须拒绝。所有候选资格只表示 source-indicated，不是历史客户端/本地真可玩结论；无音画许可不制作或公开。

## 固定实测（只读）

2026-12-27 23:11 快照，协调 09523af（已补甘夫人hold，roster blob与先前一致）、handoff 4d5a7f8、gate cf89f74。三批60候选页，47页可先形成预案，13页硬阻塞；H1/H2/H3 各3页，合计9页15版的提案，含6个非目标伴生版；38候选因容量或在制lane留待后续，0可实际发单，0正式验收。模拟恢复仍同一组，仍0真实发单。真实固定快照测试读取仓库文件，重复运行逐字节相同，并验证未改工作树。
