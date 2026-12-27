# 整页事务接单执行器（离线状态机与本地日志）

消费 `tools/hero-dispatch` 的整页提案，不替代 #41 正式验收。**无网络、无 Git 写操作、无用户 Codex 调用、无真实发单、无真实账本修改。** 只有注入的模拟适配器可走副作用分支；CLI 只在指定的私有日志目录持久化下一步，然后输出待协调者独立执行的动作与证据。两条账本分支无跨分支原子保证；不能假设两次 GitHub contents API 写入同成同败。

## 阶段与安全边界

| 当前阶段 | 可输出的下一步 | 偏离预期时 |
|---|---|---|
| prepared | CAS roster 整页（先写日志为 roster-cas-pending） | 当前两侧完整行/commit/blob 与快照不同则重规划，不能写 |
| roster-cas-pending | 查询操作结果；取得与之前 actionId 对应的确认回执及完整读回 | 不确认不进入下一步；未知/超时/其他分支变化进入需核对 |
| roster-confirmed | CAS handoff 整页（先写日志为 handoff-cas-pending） | 再比对第一侧确认后的精确 commit/blob、第二侧原始完整行；有差异就阻断 |
| handoff-cas-pending | 查询确认，完整两边回执/读回后进入 claims-confirmed | 第二写失败或读回不符，保存仅供审核的条件修复预案；绝不自动回滚或覆盖别人 |
| claims-confirmed | 先持久化 send-pending，再输出唯一 taskId、actionId 和幂等键的待发任务 | 精确两侧读回、整页独立释放确认、源资格、实时正常 admission、确切 send capability 或授权有效期有一项不符就不发 |
| send-pending | 查询该 taskId/actionId 的真实回执 | 已知成功才进入 done；未确认、超时、失败或不确定时不自动重发 |
| needs-reconciliation | 协调方独立核对 | 能证明整页两侧完成或安全续授权才恢复；只有独立证实未发且显式批准重试，才生成新 actionId（taskId 不变）；不得猜测 |
| done / aborted | 幂等终态 | 永远不再发。同 scope 的重规划不能悄悄开新任务 |

`select` 校验来自协调方可信通道单独提供的原始 plan SHA256、planner claimId、整页版本键与修订、明确伴生版 deferred、两侧完整 source/ref/blob/行和允许变更字段。稳定 `taskId` 由**完整页组的版键+修订+目标/暂缓模式**导出，故新计划、重新分配lane/batch不能绕过已有日志；修订变化产生新scope前仍须核对旧scope是否有未决发送。原始计划 `occupancy.admission=available`、非模拟、非snapshot replay且足够新，才可开始协调模式。实际模式观测须标 `coordinator-current-readback`，模拟是 `offline-simulation`，两者不能混用。实际 CLI 取当前机器时钟（仅模拟允许注入时钟）；2分钟新鲜度要求为保守措施，超时不能复用旧资格/额度/授权，需要最新证据和协调方续授权。

## 协调者使用：先实际恢复和重新规划，再运行

1. 刚获取最新 #15、#19、#41，刷新真实占用/来源，使用 planner 生成**新的、非 `--simulate`、非 `--replay-snapshot`**提案。0% / unavailable / unknown 无法开启实际模式。通过独立可信渠道固定 plan 原始 SHA256，不得由接单生产者自行替换计划摘要。
2. `select(readFileSync(plan), trustedPlanSha256, claimId)` 得到 `job.taskId`、完整版本 scope 和两侧原始 refs/rows。最新实际完整页组读回必须来自受授权读取的当前两条分支，不能用旧预热快照冒充。观测对象 `opensha.dispatch-observation/1` 的 `taskId` 等于 job.taskId，`kind` 为 `coordinator-current-readback`。`observedAt` 为当前ISO时间；以下事实中的证据摘要均来自协调方已核证据而非本工具生成的假标志：

```js
{
  schema: 'opensha.dispatch-observation/1', kind: 'coordinator-current-readback',
  taskId: job.taskId, observedAt: nowISO,
  roster: { ref: rosterHead, blob: rosterBlob, rows: completeRosterPageRows },
  handoff: { ref: handoffHead, blob: handoffBlob, rows: completeHandoffPageRows },
  admission: { status: 'available', normal: true, observedAt: nowISO, expiresAt, evidenceSha256: admissionProof },
  sendCapability: {lane: job.lane, owner: job.owner, exact: true, canSend: true, observedAt: nowISO, expiresAt, evidenceSha256: capabilityProof},
  releaseAuthorization: {taskId: job.taskId, claimId: job.claimId, lane: job.lane, owner: job.owner, coordinatorApproved: true, wholePage: true, versionKeys: job.versions.map(v=>v.versionKey), expectedRosterBlob: job.sides.roster.blob, expectedHandoffBlob: job.sides.handoff.blob, observedAt: nowISO, expiresAt, evidenceSha256: releaseProof},
  occupancy: {unitKey: job.unitKey, taskId: job.taskId, exclusive: true, observedAt: nowISO, evidenceSha256: occupancyProof},
  sourceChecks: [{versionKey, revision, source, mode:'identity', status:'confirmed-exact', observedAt:nowISO, evidenceSha256:sourceProof}]
}
```

`releaseAuthorization` 必须是原协调方**明确整页释放且同意认领**的独立证据，不可由“待协调复核，未释放”推导。`sourceChecks` 按参与的每个目标版本，逐一核准确来源、版本与适用模式；不是正式技能或音画验收。`exclusive` 必须独立核当前占用、现存交付、该页是否另有人已领。在制任务保护不因额度恢复自动解除。

3. 使用单一协调者私有持久化日志目录（同一scope不要复制到多目录），Linux/POSIX 原子rename与fsync。初次参数 `--expected-state-sha256 absent`；随后将上次返回 `stateSha256` 精确作为下次CAS precondition。日志锁已被其他协调者持有或崩溃残留时，停止并手工核对，不强行解锁。过时journal hash不会被覆盖。

```sh
node tools/hero-dispatch-executor/index.mjs \
  --plan fresh-plan.json --plan-sha256 "$TRUSTED_PLAN_SHA" --claim "$CLAIM_ID" \
  --observation fresh-observation.json --journal-dir .nsh/dispatch-executor \
  --expected-state-sha256 absent --mode coordination
```

每一步都会先持久化状态，再返回 `opensha.dispatch-next/1`。`action.sideEffect=true` 只表示该动作需由协调方**另行**执行；`proposalOnly=true` 和 `externalExecutionAllowed=false` 表示本工具无外部执行权限。协调方必须核模式是 coordination、`simulationOnly=false`、日志已持久化且当前仍是输出 `stateSha256` 与 actionId 后，才依已有用户授权使用适当工具。不要自动扫描/发送旧输出。如果本次只返回 `prepared`、`roster-confirmed`、`claims-confirmed`、`observe-*`、`reconcile` 或 `done`，不执行任何外部副作用。

4. 当 `action.kind=cas-roster` 或 `cas-handoff`，用输出准确 `branch`、`path`、`expectedRef` 和 `expectedBlob` 再读当前真实内容。利用 `csv.mjs` 的 `prepareCsvPatch(latestBytes, action, pinnedParser)` 纯函数生成新文本和 Git blob SHA；`pinnedParser` 是 #41 `parseRoster` 或 `handoffRows` 原实现。函数严格比较原始blob、完整页面范围与预期行，保持非目标行逐字节不动及BOM/行尾；只返回拟改 `content`，**不写文件、不调用 API**。协调者才可用受授权 GitHub文件CAS更新恰当分支的该文件，然后独立读取确切返回commit/blob和整个页组。CAS操作回执放到下一次 observation：

```js
receipt: {taskId, actionId, side:'roster', status:'confirmed', beforeRef, beforeBlob,
          afterRef, afterBlob, observedAt, evidenceSha256}
```

第二侧操作使用 `side:'handoff'`。失败/超时未知回执分别为 `status:'failed'/'unknown'`，带同一taskId/actionId、独立 evidenceSha256 与当前采集时间；不虚构 afterRef/blob。修复预案仅在第一侧仍为已确认commit/blob且第二侧仍原样时显示条件完成方案（需独立批准后再执行）；任何混合、差异均必须重新读回，不自动rollback。

**不同页组选中提案共享同两文件，不能并行拿同一个旧blob写。** 必须由同一协调者串行登记，每成功一组后刷新两侧头与占用，重新规划剩余组并用新的未使用batch标签；已有同组日志保留，不重复发送。生产任务可在各自两侧确认后独立并发执行。

5. `send` 输出已完整绑定领取的owner/lane、该页全部版本（含 deferred 不生产）、逐将验收约束、稳定 taskId/幂等键和当前 actionId。协调者在实际正常 admission 与精确可发送能力下自行调用授权任务接口，把 taskId作为关联键。成功回执只能是已真实接受该task的独立记录摘要，不把请求发出、200、超时、未知状态当成功；不得在日志或输出存token、私人线程ID或私有回执正文。传 `receipt:{taskId,actionId,status:'confirmed',receiptSha256,evidenceSha256,observedAt}`，其中摘要应绑定受验证的真实回执。无回执时监控该taskId，超时进需核对。晚到真实回执通过 `resolution:{kind:'confirmed-send',taskId,coordinatorConfirmed:true,evidenceSha256,observedAt,receipt:...}` 收敛。明确未发才可 `kind:'verified-no-send-retry'` +同一actionId+`retryAuthorized:true`+独立证据，且重新核验两边/额度/能力。`verified-renew-claim` 必须 `verifiedNoSecondWrite:true`；`confirmed-claims` 只有独立核实两边全部新行已正确登记才接受，`verified-aborted` 仅全部原行恢复才标终态，永不自动回滚。不把哈希当作外部事实真实性认证，协调方负责证据语义与信任。

## 离线测试与真正的限制

```sh
node --test tools/hero-dispatch-executor/index.test.mjs
# 真实固定三批快照回归，使用 #71 README 的两份 gate parser 固定 Git 字节；
# 可从已有对象导出到 .nsh/dispatch-gate，或指定 OPENSHA_DISPATCH_GATE_ROOT。
node --test tools/hero-dispatch-executor/real.test.mjs
```

19项模拟负控 + 3项真实固定输入模拟测试：9个真实预案、15个版本、18次纯内存全CSV补丁、9次mock send；非目标行逐字节不变、BOM保持、每组一次模拟发送，实际模式被既有 blocked/simulated 计划拒绝，实际发送及账本修改均为0。另验二次CAS失败、被他人改动、写前崩溃、pending无回执、晚到真实回执、明确未发重试、journal锁和哈希CAS、过期授权、整页释放证明等。`simulateOnce` 只接受 `kind:'offline-simulation'` 的显式注入mock adapter (`load, observe, persist, simulateEffect`)，先持久化再模拟；未实现真实adapter，不调用个人Code任务工具。没有实现任意跨系统事务原子性、provider回执鉴真、全局锁服务或正式逐将验收对接；唯一协调日志目录和独立事实审查是运行前提。
