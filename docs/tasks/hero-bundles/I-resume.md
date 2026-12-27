# I 经典身份接线交接 · PR #24

分支 `codex/hero-pilot-integration`。历史基线 `b8b304aadd404377115524daa8e9f8ced72086d1` 的 64 局加上 `5bc660ef937d2b8b074a4d3e69bc3bfeeceef4bd` 界荀彧 209 步新局，合计 29 版、65 局、14545 步、637 次技能缺音。在 2b154b0 上加入蒯越蒯良 3 局后共 30 版、68 局、15215 步、668 次技能缺音。正式整将 0/30。试点默认关闭，原 25/93 保留。当前 SHA 以 PR 最新 CI 为准，旧版报告不能替代新提交。

## 从仓库复验

- 按 AGENTS.md 安装工具。仓库根目录执行 `node tools/ci.mjs code proof art`。改 Lean 后运行 `node tools/verify.mjs --generate`，检查 `git diff -- engine/generated.ts`。仅查一版可先在 formal 下运行 `lake build`，回根目录运行下表驱动。报告由 `tools/hero-evidence.mjs` 写至 `.nsh/ci/reports/hero-pilots/<versionKey>.json`，私有手牌、存档与轨迹不要提交。
- 接线从 `formal/OpenSha/Roster.lean`、`standard/hero-pilot.ts` 的 pilotRegistry 和 active、`engine/cards.ts` 场景校验、`engine/abilities/pilot-contract.ts` 的 nativeSkills 开始。按版本键和外部技能 ID 绑定，沿用已有驱动的模式及规则包限制。主动技同步 TS 与 Lean 的 Intent。被动技挂真实结算窗口。用 `perspective` 给当前席位展示合法动作，`submit` 只接受当次版本戳，`trySubmit` 拒绝后原局不变。重放校验见 `formal/OpenSha/Pilot.lean`。新触发需保留当前驱动已有的所有策略及负例。
- `pilotIdentity(5,versionKey)` 运行真实选将。仅在临时副本修改 `content/hero-pilot.ts` 的 enableHeroPilot 和 pilotVersion，按逐版 JSON 的 verification.application 运行并追加 `--target web`。界荀彧运行 `node tools/verify-h4.mjs`，种子 1 策略 3 在修订 141、192、200 验证节命摸后恰达体力上限，仅 draw，无 bonus，第一处错席回放应被 Lean 拒绝。轨迹 SHA256 为 `1631d2c702ab97dabc4ed80ceb6d460c4dc1f384c1a9ebffbd1f3d95ab5b5c53`。
- #54 的 I 适配来自 `ad7c4d24b6a3f9f2f0902a641730ebbe1e58fc0c`，接线提交 `bfd17db8bbb690a67ce3bd1650f2a180cdc7f477`。公开技能提交 origin，生命周期由 `engine/voice-origin.ts` 生成，`ui/hero-voice.ts` 核权属和来源，`ui/media.ts` 及 `ui/voice-playback.ts` 管理播放与恢复水位。approvedPilotVoices 为空，NSH 尚无可靠 playing 证明。请求、结束、错误和测试播放器均不能签收。复验 `node tools/verify-voice-life.mjs`。每版仍缺授权音画、实播和独立复核。

## 逐版记录

表中驱动名对应 `node tools/verify-名称.mjs`。末栏只核对声明的 unobserved，空项不证明技能语义、所有条件或素材已验收。马术为实局静默距离查询，不应补造语音事件。点击版本查看精确技能地址、种子、应用入口和待验项。

|经典版|局 / 步|缺音|驱动|未触发公开分支|
|---|---:|---:|---|---|
|[蒯越蒯良 msgs-3101-classic](integration/msgs-3101-classic.json)|3 / 670|31|kuai|无登记缺口|
|[界典韦 msgs-1065-classic](integration/msgs-1065-classic.json)|1 / 231|5|h4|无登记缺口|
|[界吴懿 msgs-12409-classic](integration/msgs-12409-classic.json)|4 / 1161|56|windows|无登记缺口|
|[界张嶷 msgs-13237-classic](integration/msgs-13237-classic.json)|6 / 1054|38|rong|无登记缺口|
|[吴班 msgs-13406-classic](integration/msgs-13406-classic.json)|1 / 155|4|h109|无登记缺口|
|[谋郭攸之 msgs-17464-classic](integration/msgs-17464-classic.json)|1 / 78|5|guo|无登记缺口|
|[界郭嘉 msgs-2048-classic](integration/msgs-2048-classic.json)|2 / 715|36|h4|无登记缺口|
|[界荀彧 msgs-2153-classic](integration/msgs-2153-classic.json)|3 / 727|21|h4|无登记缺口|
|[SP庞德 msgs-2200-classic](integration/msgs-2200-classic.json)|3 / 891|14|windows|马术 sk-2201/base（静默）|
|[赵统赵广 msgs-2468-classic](integration/msgs-2468-classic.json)|2 / 358|7|yizan|无登记缺口|
|[钟会 msgs-263-classic](integration/msgs-263-classic.json)|2 / 471|22|h3-third|无登记缺口|
|[糜竺 msgs-2762-classic](integration/msgs-2762-classic.json)|2 / 201|4|gifts|无登记缺口|
|[邓芝 msgs-2797-classic](integration/msgs-2797-classic.json)|1 / 136|4|deng|无登记缺口|
|[毛玠 msgs-2828-classic](integration/msgs-2828-classic.json)|2 / 344|18|gifts|无登记缺口|
|[界周仓 msgs-2973-classic](integration/msgs-2973-classic.json)|4 / 986|31|windows|无登记缺口|
|[SP孙尚香 msgs-3004-classic](integration/msgs-3004-classic.json)|1 / 268|6|sun|无登记缺口|
|[谋马超 msgs-3521-classic](integration/msgs-3521-classic.json)|3 / 462|12|h207|马术 sk-3522/distance（静默）|
|[谋黄忠 msgs-3525-classic](integration/msgs-3525-classic.json)|1 / 257|3|h207|无登记缺口|
|[司马朗 msgs-3602-classic](integration/msgs-3602-classic.json)|1 / 396|18|h3|无登记缺口|
|[羊祜 msgs-3670-classic](integration/msgs-3670-classic.json)|4 / 1100|112|windows|无登记缺口|
|[杜畿 msgs-3776-classic](integration/msgs-3776-classic.json)|2 / 433|12|h3-third|无登记缺口|
|[SP蔡文姬 msgs-3807-classic](integration/msgs-3807-classic.json)|3 / 455|16|h3|无登记缺口|
|[SP曹仁 msgs-3833-classic](integration/msgs-3833-classic.json)|2 / 275|12|h3|无登记缺口|
|[戏志才 msgs-3956-classic](integration/msgs-3956-classic.json)|2 / 372|46|h3-third|无登记缺口|
|[马忠 msgs-3986-classic](integration/msgs-3986-classic.json)|1 / 306|11|gifts|无登记缺口|
|[李通 msgs-3990-classic](integration/msgs-3990-classic.json)|1 / 249|7|h3-third|无登记缺口|
|[程昱 msgs-3998-classic](integration/msgs-3998-classic.json)|1 / 176|13|h3-third|无登记缺口|
|[杨修 msgs-4084-classic](integration/msgs-4084-classic.json)|3 / 1005|16|h3-third|无登记缺口|
|[裴秀 msgs-4367-classic](integration/msgs-4367-classic.json)|5 / 980|82|atlas|无登记缺口|
|[王濬 msgs-4743-classic](integration/msgs-4743-classic.json)|1 / 303|6|hero-pilot|无登记缺口|

## 待消费候选

- I3 独立处理马岱 msgs-1541-classic、吴懿 msgs-3345-classic。尚未拿到 I3 固定交付 SHA。不要重复开发或将界吴懿的回执复用给吴懿。
- #60 H4 第二批 `b27aeb58a7d4739ea328c6764383255095bfa1f3` 的 `docs/tasks/hero-bundles/H4B2-Ibfd17db8.patch` 供界王基 17025、蒯越蒯良 3101、毌丘俭 3120。3101@35827 已单独迁入，审时阴先确认再查看，查看后必须赠牌，勿覆盖此隐私修正。17025 修订待核，3120 待迁入。原补丁基于 bfd17db8，迁入前逐项比对现有 H4、赠牌及毛玠验证，不覆盖后续提交，逐版重验。
- #61 H4B `eebc7f7e20f7b24827495af3dd8b3c5beb8f7788` 的 `engine/abilities/h4-batch2b/` 仅独立候选。郝昭 2611 先核增减牌上限差异，曹仁 1990 核据守版本与翻面，曹纯 2475 补实际装备离区、支付和距离。三者均无 I 实局资格回执。I2 独立处理排位。
