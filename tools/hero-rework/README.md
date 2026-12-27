# 逐将验收返工队列

本工具与 `hero-acceptance` (#41) 叠加，**不替代门禁、不认领、不制作/下载音画、不启动 Agent、不写共享账本**。#50 的语音宿主审核、#58 的分层/卡位审核用于产生原门禁所需独立真实证据；队列不把 fixture/孤立宿主、局部像素复原、旧候选结果或游戏事件命中提升为播放或整将验收。

## 正式验收（唯一能输出 complete 的 CLI 路径）

```sh
node --test tools/hero-rework/index.test.mjs
node tools/hero-rework/index.mjs \
  --roster /trusted/full-roster.csv --roster-sha SHA256 \
  --candidate FULL_GIT_SHA --root /candidate/clean-checkout \
  --deliveries /private/deliveries --receipts /private/receipts \
  --evidence-root /private/evidence --trust /trusted/independent-approval.json --trust-sha SHA256 \
  --require-complete
```

Node 24，无第三方依赖。程序执行现有 `hero-acceptance/index.mjs`，接收其实际候选和范围绑定结果，不接收生产者自写的 pass 报告。固定完整范围及独立审核登记的 SHA，须由协调者独立提供。每版只有 gate pass 才 complete；deferred 不计算完成，pending 按问题返工，缺少、过期或错误候选的凭据无法放行。CLI `--require-complete` 在任何 pending 或没有完成项时退出1；输入/门禁执行错误退出2。不输出私人凭据内容。

`schema=opensha-hero-rework/1` 输出 candidate、rosterSha256、pilotOnly、summary、rows（versionKey、status、gateStatus、deliverySha256、receiptSha256、pilotReceiptSha256、workIds）及 queue。每工单 id= SHA-256(candidate, versionKey, gate, target)，重复门禁/同地址的记录归并；没有时间戳或随机值。工单含 exact target、原门禁 issues、category、action、attempts、maxAttempts、state。已证 gate 的失败条目区分 source data、不适用资格待核、过期/不可信审核、授权、未验、规则测试缺口；实际同候选可信签收中明确 false 且日志摘要通过的分支/Lean/恢复测试标 code-test-failed，不推断根因。没有完整证据时只能记测试缺口。

授权、资格、独立审批、音画复核/实际播放 work items 一律 hold，禁止自动重绘、录音、分发；代码/资料补齐和复测可以由生产管理器认领 ready，但本工具不执行。可选由协调者固定尝试账本 `--attempts attempts.json --attempts-sha SHA256`（JSON 对象，work id → 非负已执行次数）；同候选同工单至多2次，超限 exhausted，人工处理。hold 为0次。新候选需重新固定、不得用旧证据通过；调度者仍须维护跨候选/时间预算上限，不能以不断换 SHA 无限重试。

库接口 `planGate(gate,{candidate,rosterSha256,keys},{attempts,pilot,observations,receiptRecords})` 和 `pilotObservation(binding,rawBytes)` 可供派单规划器做 dry-run。库调用方必须直接取可信 #41 结果；库不是密码学人审认证器，也不提供对外授权。队列仅为最小确定性缺口，不是自动发起执行授权。

## 历史正式接入试点的只读诊断

```sh
node tools/hero-rework/index.mjs \
  --roster tools/hero-rework/fixtures/identity-roster.csv --roster-sha b86adc6f2050df4b306af989c194551f5b8fd9411d8dd41595470840a4298d42 \
  --candidate 5ef88e2beca6aa18fc5aafda52b66f092a15cf87 --root /repo/with/identity-objects \
  --pilot-index tools/hero-rework/fixtures/identity-index.json --pilot-index-sha d02192d29796bd28ef56894f5c63604b66d55bcec84b9000321047aedd33c6a1
node tools/hero-rework/index.mjs \
  --roster tools/hero-rework/fixtures/ranked-roster.csv --roster-sha bd07183a11ad5480c2b4ff060ac68bae40221aca96904cc87c861f58346c7b0b \
  --candidate 2cb5ddf92620842e34056e3e144a3e3e1fdb9c07 --root /repo/with/ranked-objects \
  --pilot-index tools/hero-rework/fixtures/ranked-index.json --pilot-index-sha 787ce7b502a2e774ccdae431c021f8c939befb468f2357d853661ad46a9e1e85
```

这两份 roster 是供只读诊断的**明确子范围**，不是正式 gate 全量验收配置。index 固定 candidate、receiptCommit、rosterSha256、每版公开 JSON 的路径与 SHA-256；只允许精准 integration/ranked/<versionKey>.json，先核候选到回执提交的祖先关系，再从已存在 Git 对象读取原始 JSON 字节。每份必须版本相符且 accepted=false。历史试点不等同 #41 独立签收，全部 hold，不能通过，也不从单场或某年排位名单自动判定其它目标模式。私有媒体、权利凭据、原始声音和私人轨迹不在这个目录。

本次自有 Dot Node24.24.0 真实执行上述 CLI 的 pilot 入口（内存代码及只读本地 Git；独立拉取公开文本并重新计算49个 Git blob SHA 均一致）。身份34版候选 5ef88e2 / 回执提交 91ee298；历史排位15版 2cb5ddf。结果：

| 范围 | pending | complete | hold | ready |
| --- | ---: | ---: | ---: | ---: |
| 34身份 | 34 | 0 | 272 | 0 |
| 15历史排位 | 15 | 0 | 120 | 0 |

两组分别有34/15画像权利、34/15语音权利、34/15真实播放和独立审核缺口；每版又需独立确认两个模式资格。不是49位独立武将，同一版本可能在两个候选出现。目录中保存的只是对应真实公开 JSON 的固定引用及摘要。新定向8/8加既有 #41 16/16 共24/24测试在同一 Node 内存运行通过，未执行重型 Lean、未运行正式私有整将门禁、未部署。
