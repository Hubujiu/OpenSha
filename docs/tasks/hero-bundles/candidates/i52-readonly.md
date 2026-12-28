# I52 迁入前只读比对

QA 候选 9e128dde8909271dd65cae3763f6bec0de022b0d，树 f050c1971d1f78152cc6434f11a1f87c9933a024。与 a974ce0、73639ac 分别执行 git merge-base，均为 39ff1cff2ecb3cb184932a857896755369216a5d。仅检查 git diff 和 git show，未合并、未写 QA、未跑累计 CI。

以三条分支分别相对共同基线的文件名交集计算，3120 与 QA 共有 17 个改动路径，17025 与 QA 共有 19 个。文件交集只用于提示人工核对，不代表实际合并冲突数。

1. 保留原 50 项以及末尾 12848、1556 的完整注册顺序。新增者仅在其后追加，分别保留主动入口、准确版本和模式检查。核对 standard/hero-pilot.ts、engine/abilities/pilot-contract.ts、engine/cards.ts、formal/OpenSha/Roster.lean、tests/pilot-roster-contract.ts、tests/qingjian-migration.test.ts。engine/generated.ts 从最终 Lean 源重生成。
2. 在 engine/effects.ts、game.ts、intent.ts、kernel.ts、model.ts、rules.ts、skills.ts 的共享入口逐项保留各自分支。formal/OpenSha/Intent.lean 和 Kernel.lean 需保留 QA 的带下标 statusMatchesQian、QianShixia.accepts、JieDai.accepts 与 Transition 等价证明，再分别检查 3120 的 honorGate 和 17025 的 wangLedger。3120 复用 fields 和 awakened，不覆盖牵招状态；其语音补丁单独审查。
3. 17025 另与 QA 同改 formal/Main.lean、formal/OpenSha/State.lean。必须保留杨阜、牵招、界马岱三层整局格式检查及顺序。牵招 14 个 qian 字段，界马岱 daiTurn、daiPaid、daiBan、daiMenu，均不能因界王基而漏掉。界王基另有 wangPoint、wangPeak、wangUses、wangFunded、wangOffer、wangInspect 六项。冻结实现为逐帧缺省，仅无此人且无候选时可补零。累计时还需验证跨帧混合格式、部分缺失、真候选缺失，不能将空字段视为有效授权。
4. tools/verify.mjs 保留 h2-yang、h2-qian、h2-jie-dai，新增驱动在后。复核 49/50/51 历史格式驱动和 52 版既有回放。新 QA 字段可能改变重生成轨迹哈希，即使存档相同。冻结证据须用原树复验；累计树另记轨迹，不覆盖历史值。本次未在 52 上做任何运行验收。
