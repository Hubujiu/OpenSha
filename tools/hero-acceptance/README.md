# 武将逐版验收门禁（身份场 / 排位场）

用户要求合格武将的显示名称、立绘、每个技能及分支、台词、语音、实际释放技能后的正确语音均逐个验收。批处理只提高调度效率，不能以甲的整局替代乙的整局，也不能把作品候选、录音地址、纯内存事件、草稿或测试总数记作正式通过。

## 运行

Node 24+，无额外依赖。先由协调方固定本次**完整**工单表、集成候选 Git SHA 和独立审核人确认的验收清单摘要。将对应版本的交付记录（每份 JSON 只含一个版本）和独立签收记录分别放在目录中。有的历史记录使用 `version_key/hero/page/profile/lines/portrait`，有的使用 `versionKey/name/source/history/voice/art`；本工具兼容两者，不改变原始字节摘要。冲突字段及重复版本键拒绝。

```sh
node --test tools/hero-acceptance/index.test.mjs
node tools/hero-acceptance/index.mjs \
  --roster /path/to/pinned-roster.csv --roster-sha <64位SHA256> \
  --deliveries /path/to/deliveries --receipts /path/to/receipts \
  --root /path/to/clean-candidate-checkout --candidate <40位GitSHA> \
  --evidence-root /path/to/private-test-evidence \
  --trust /path/to/independent-approval-registry.json --trust-sha <64位SHA256> \
  --require-pass
```

不带 `--require-pass` 可以在开发过程中输出逐版 JSON 缺口报告。带该参数时，任一 `pending` 或没有任何 `pass` 均退出 1；输入损坏、范围摘要不一致、候选工作树不干净或版本键重复退出 2。 `deferred` 仅在独立审核已确认**两种目标模式皆不适用**且基础资料完整时产生，**不是通过、不是完成范围中的其他模式**。开发者不能为赶工将不明模式自行设为不适用。完整工单表不能随意缩成小批验收以掩盖缺项。

不下载素材、不生成媒体、不上传原画或原声，不会直接播放音频。立绘与语音最终资源从指定 Git 候选提交读其真实 blob 并验证 SHA-256。原画仅记录已核对的参考摘要；权利证明、逐图检查、听审、对局与 Lean 日志留在授权可访问的私有证据目录，避免公开隐藏身份、手牌或私人许可。私有证据路径限定在根目录内。

## 两份输入记录的契约

每份交付 JSON 沿用 #15 的页面组合同。需准确的 `unit_key/versionKey/name/version/faction/source/revision`、性别、体力及上限、原创背景与根据、技能的 ID/名称/来源/修订/角色、原图参考 SHA-256，以及按 `address={versionKey,kind,sourceId,skillId?,branchId}` 列出的原创字幕与触发说明。技能角色省略时按印刷技能处理；派生技使用父技能 ID 或由独立审核确认的派生角色标识。只有文件路径、计划录音或自填 approved 字段不会通过。

每份独立签收 JSON（schema=`opensha-hero-acceptance/1`）须用下列字段，均绑定到确切版本、候选提交和证据：

| 字段 | 必要内容 |
|---|---|
| 根 | versionKey、candidateCommit（完整）、deliverySha256（交付文件原始字节）、reviewerId（不同于交付 owner）、evidenceKind=real |
| sourceReview | reviewed、name/version/faction/source/revision 与原工单一致，profileApproved、linesApproved、独立审核证据；skills 与全部技能描述精确匹配；skillBranches 为每个 ID 的全部可执行规则分支 ID 列表、skillSourceIds 为该 ID 的独立核定事件来源列表；eligibility.identity / eligibility.ranked 各含布尔 applicable、明确 reason、source |
| portrait | referenceSha256（已核对原图）、files.master/foreground/paper/render（四份不同资源的 path/sha256；前三份 PNG，游戏导出允许 PNG/WebP）、rights（approved、basis、permitsGameUse、permitsDistribution、evidence）、visualReview（passed、name、referenceSha256、candidateSha256、四角色 fileHashes、evidence、checks） |
| portrait.visualReview.checks | identity、pose、clothing、weapon、composition、background、style、layers、cardPreview 必须逐项真实看图确认；母稿 2:3 透明 1024×1536 或以上、人物层有透明通道、卡位至少112×160，结构检查只是初筛 |
| cues[] | 交付声线地址逐项精确对应；subtitle、trigger 一致；audio（已提交 mono 16-bit PCM WAV 的 path/sha256）、rights 同上、listened（passed、audioSha256、subtitle、clear、evidence）；triggerMode=public-event 或经独立核实的 audition-only（auditionOnlyReviewed、auditionOnlyReason） |
| modes.identity / modes.ranked | 仅对实际适用模式：kind=actual-game、versionKey、candidateCommit、mode、selectedVersionKey、displayedName、portraitSha256、terminal=true、result、moves>0、trace + applicationEvidence 私有证据；restore.passed 且前后状态 SHA 一致；lean.passed、moves 等于实局、evidence |
| modes.*.skillCases[] | 逐技能 skillId、kind=actual-rule、branches（逐分支 branchId、positive、negative、拒绝前后哈希相等、evidence）；不能用代表性技能替代整个清单 |
| modes.*.playback[] | 逐公开事件地址（含入场、阵亡、胜利及其余公开事件）实际播放器 kind=actual-audio、versionKey、candidateCommit、mode、audioSha256、displayedSubtitle、publicEvent、started、ended、durationMs、全局唯一 eventId（模式/局/序号），cancelSilent、hiddenSilent、restoreSilent、wrongSourceSilent、evidence；播放时长须与 WAV 接近 |

所有证据引用均为 `{path,sha256}`；实际图像/声音文件从候选 Git blob 读取，其他证据在私有目录。试听专用分支必须经独立确认，不允许把某技能所有分支伪称试听专用；每个技能与基本生命周期至少有一个实际公开触发语音。原版规则未有某公开事件时先由项目负责人核实设计，不靠缺项放行。

独立批准登记表是 JSON 数组，每项 `{versionKey,candidateCommit,reviewerId,receiptSha256}`。此文件和其 SHA-256 必须由协调方/独立审核人从可信渠道单独交付，**不由生产者自行生成批准表**。改动候选提交、原始交付文件、实际媒体或签收均需重审。门禁验证绑定、覆盖、字节、格式以及有独立可信审核的事实声明；它不具有独立密码学认证人的能力，不会凭 SHA 判断画意、权利归属、台词自然度，也不能单靠日志证明当时确实执行。审核人仍须实际听审、截图/画面复核、在正确候选运行真实场景和 Lean，保存可信日志，审核后才登记摘要。开发测试中的虚构内存控制仅证明工具行为，不是正式验收。CI 自动运行工具的定向负控；正式候选还须使用实际证据调用此 CLI，不把工具自测成功当成实际验收通过。

## 首轮实查（2026-12-27 20:20 附近）

协调表固定 `c710ecd80eab637a6548619ff8188dcbfd305fea`，共 1010 个版本键；从 PR #21、#22、#25–#31、#33–#36 的实际分支读取 47 份逐版交付 JSON（不下载图片、录音）。47 份均缺独立正式签收，0 通过；其它 963 份未纳入本次交付快照，未知旧分工进度，不得解释为没有开发。两个额外硬缺项：王濬断索尚缺技能单页修订号（已有武将页 35663 的交叉核对）；缘关羽性别字段为空。#24 已有实局、Lean 与恢复证据，但凭据合同尚未齐全，不能把它们或已通过 CI 的独立模块误算整将成品。下一步由 I / I2 和逐版独立审核人生成实际运行/听审/画面证据并由协调方登记可信摘要。
