# 武将实际语音验收驱动（独立，不接管 App）

本工具服务逐版本、逐技能/分支的语音与字幕验收。它从当前候选真实 `ui/hero-voice.ts` 读取 `pilotSpeech` 公共事件/权属筛选、`publicVoiceEvents` 和 `heroVoiceQueue`，而不是复制或猜测规则。**不改变 UI、引擎、身份场 #24 或排位 #39 分支；不向正式游戏注入声线。**

## 已实查的真实候选

- 身份 #24：`2999ca9f18a977707c65e01860bc86d200e77bfd`，[CI 52110154122](https://github.com/Hubujiu/OpenSha/actions/runs/52110154122) 通过。
- 排位 #39：`5655410f4e4eae34c961180eecba2e8d5cb45113`，[CI 52109408877](https://github.com/Hubujiu/OpenSha/actions/runs/52109408877) 通过。
- 两份队列源码相同，Git blob `3e95a7e811bdb04e50a61e79937671776f7e69fd`，SHA-256 `f9c98563409a3a359a083fdf25ce5afb67580f2e1c7b0c2b721fae45e9897e43`。测试 fixture 是从用户项目读取的固定源码 (非音频、非改写的替代队列)；测试严格核对源码摘要并由 Node 的 stripTypeScriptTypes 执行原运行时代码。
- `approvedPilotVoices` 都是空数组；`pilotSpeech` 目前只路由可见且本人精确拥有的 printed 技能，派生/授予技及入场/阵亡/胜负生命周期没有正式路由。`ui/media.ts` 只有 AudioPlayer.play/end/error 调用，未找到可靠 playing/start 回执或 `ticket.clip.subtitle` 专属字幕同步。现有 App 在真实提交后调用 heroEvents，不能因为公开事件或队列命中即宣称发声。前置检查是针对实际代码的明确结构找缺，不是完备静态证明。

## 使用

```sh
node --test tools/hero-audio-audit/index.test.mjs
node tools/hero-audio-audit/index.mjs --root /path/to/checkout --candidate <完整候选Git SHA>
```

Node 24+。仅从已获取的授权本地 Git 对象读取确切候选的代码 blob；不联网下载原声、不读无关素材。候选未改动或新增正式录音前，前置检查只报告缺口和空声库，不会伪造录音。要检查已获许可实际 WAV，提供独立固定的两个清单及各自 SHA-256：

```sh
node tools/hero-audio-audit/index.mjs --root /path/to/checkout --candidate <SHA> \
  --manifest /private/approved-assets.json --manifest-sha <SHA256> \
  --permission /private/independent-permission.json --permission-sha <SHA256>
```

approved-assets.json 内容为 `{schema:"opensha-approved-voice-audit/1",candidateCommit,assets:[...]}`。每项含 exact address（versionKey/kind/sourceId/skillId/branchId）、take、audio（art/voice/hero/ 内 WAV）、sha256、subtitle、kind=approved-recording、approved=true。独立 permission 数组逐项确认 candidateCommit、address、take、audio、audioSha256、subtitleSha256、permitsPrivatePlayback=true、evidenceSha256、reviewerId。先核正确权限、地址及摘要，再读取候选 Git blob，拒绝缺文件、错摘要、静音或非法 PCM。此处是私下验收播放授权，不代替正式游戏改编、分发权与人审；不要将许可文件、原始语音或私人证据公开入库。

## 驱动与宿主契约

`driver.mjs` 的 `voiceDriver({candidate,assets,host,binding,captureKind})` 是可在独立浏览器/NSH 测试 harness 中调用的通用驱动。candidate 必须是真实候选模块；binding 固定 candidateCommit/queueSha256/identity 或 ranked；assets 为已审核清单及真实文件 bytes（Node 的 approvedAssets 可在私有受控 harness 中读取）。逐条调用 reset(matchId, afterSeq)、observe(committedPerspective, afterSeq, caseId)、restore(...)、mute(...)、exit()、whenIdle()。传入必须是**已提交、公开 Perspective** 与明确实际场景，不得把草案、完整私有局面或伪造的事件当作真实输入。`publicVoiceEvents` 与 `pilotSpeech` 在真实候选提供公开权属，工具再检查模式、事件及选中版本。队列有水位、串行、迟到回调隔离；恢复或静音取消已播和未加载旧票据，先清字幕与停播再开始下一票据。

`web-host.mjs` 实现标准 HTMLAudioElement 宿主适配器：使用给定 bytes 的 Blob，playing 回调才算开始，ended 记录真实播放器位置；错误、未开始就结束、只 resolve play promise、时长大幅不符、字幕读回错误、清除/停播失败均不合格。实际播放期间字幕元素显示对应逐字文本，结束/取消清空。未来 NSH App 可按同一 host.prepare/started/ended/error、show/read/clearSubtitle、stop/dispose、now 契约接入真实 AudioPlayer，切勿用 play() resolve 冒充开始；与 I/I2 协调后再修改正式宿主。

`auditBatch({driver,cases,timeoutMs})` 支持多版本、每精确语音地址独立正反例。每个 case 含 `{id,matchId,afterSeq,steps:[...],expected:[{address,status,seq,audioSha256}]}`。步骤为 observe(view/after)、restore(matchId/afterSeq)、mute(value)、exit 或 wait。正向要求实际 host 回调完成、字幕与时长匹配；负向要求静默并标 `negativeFor:{address,control}`，五项为 wrong-identity、wrong-source、cancel、hidden、restore；取消还需独立的拒绝动作编号及相同前后状态摘要 `rejection:{actionId,before,after}`。工具核对每个负向场景的结构及行为，并逐地址列出缺少哪项，所有选中最小 take 地址必须完成正向及五项负向。其余 takes 仍须独立听审，不冒充已播放。同一版本其他源或分支不可替代该地址。生命周期映射当前未接，相关地址会保持未通过；后续正式路由需先定义可靠生命周期负控。

完整报告记录具体 candidate、queue SHA、mode、captureKind、hostKind、每事件地址、编号、对应文件摘要、playing/ended、时长与实际读回字幕、清理失败、case 及逐地址缺口。明确 test fixture 或 isolated-host-callback；真实应用集成、物理设备实际听到声音和正式验收均为 false，不能直接填入 #41 的正式签收。技术工具的 caseAssertionsPassed 与全地址 contractPassed 分开，假宿主或测试信号即使全绿也不是实际配音验收。还需独立审核真实宿主实际运行/听审，签收才能进入正式门禁。

## 此次实际测试与限制

14 项 Node 24 定向测试通过，包含真实候选固定队列、精确版本/技能/来源/分支、串行、隐藏/错误身份/取消、错误分支、恢复水位、静音、迟到加载、宿主缺回执/时长/字幕错误、权限和真实地址齐全负控；以极短非音乐 PCM 字节脉冲和明确假宿主运行，不含任何参考音乐、用户原声、实际新角色配音。Web 适配器使用 EventTarget 假播放器验证回调顺序和资源释放。实际尝试启动 Chromium：普通沙箱临时目录只读；获准临时启动后本机 wrapper 对应的 `/usr/lib/chromium/chromium` 不存在，Playwright 的 Chromium cache 同样无可运行 binary。没有真实 Web/原生有声验收结果，无需重复空跑。真实应用播放器、派生/生命周期路由、获批声库、逐句人审和设备验收仍须落实。
