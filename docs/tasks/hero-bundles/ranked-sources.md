# 双人排位 · 历史入池与经典版技能

[二十八版逐局复验](ranked-results-28.md)另列每版真实胜负局、恢复与语音地址对照。各历史小节描述当时进度。

## 程昱 2026 S12 试点

[程昱独立记录](ranked/msgs-3998-classic.json)固定 msgs-3998-classic 修订 31044。[2026 S12 公告](https://www.sanguosha.cn/pc/news-detail-2438.html)正式池 SP 第 2 行第 3 列列有程昱，沿用下方 18 名标准将交集。复用 [#44 两局的选将和决策](https://github.com/Hubujiu/OpenSha/blob/06619b3713692cf74240b2b2594794b7b22cd968/docs/tasks/hero-bundles/acceptance/msgs-3998-classic.json)，在本分支重新开局。种子 0 的 132 步覆盖设伏、令牌无效和贲育补牌，种子 4 的 141 步覆盖设伏、令牌无效和贲育弃牌反击。两局分别恢复并结算，第二份完整轨迹另存为 .nsh/verify/msgs-3998-classic-4.ndjson。种子 7 另测阵亡清空伏兵。应用筛选 sk-3999，种子 4 从第三个候选进入。

Lean 在双人排位核对伏兵区的归属、转移方向和中间路径。隐藏牌名匹配及可选放弃另由规则测试覆盖。其他席只能见伏兵数量。两局 23 次公开触发均缺审批录音，未验证真实播放、听感、同步字幕或生命周期语音。立绘授权、分层、实机卡位和独立复核仍待验。

## SP曹仁历史排位试点

[独立记录](ranked/msgs-3833-classic.json)采用 [#37 交付](https://github.com/Hubujiu/OpenSha/blob/c962f6d39e308c6dacb9a1e711a7cf9bf022eaec/docs/tasks/hero-bundles/deliveries/msgs-3833.json) 的 msgs-3833-classic 修订 41427。依据[第十三赛季换上](https://www.sanguosha.cn/pc/news-detail-526.html)与 [2020 S8 移除](https://www.sanguosha.cn/pc/news-detail-851.html)，只用原 25+1 历史试点。2026 S12 不包含该版。种子 5 选将、129 步终局，伪溃失去体力后按有闪与无闪分别出杀、弃牌，励战为选中的伤者摸牌。另测取消、越权、隐私和读档。使用 sk-3845 过滤应用用例。6 次公开触发均缺审批录音，立绘与独立听审待核。

## 初始七版与重放

固定 [#24 的 2999ca9](https://github.com/Hubujiu/OpenSha/actions/runs/52110154122)。在 `engine/rules.ts` 同时保留界张嶷矢志和谋黄忠无武器转化判断。原四版 25+1 试点沿用各自场景、候选、种子和记录。新三版分别按 [2026 S12 公告](https://www.sanguosha.cn/pc/news-detail-2438.html) 的[正式双人排位名单](https://www.sanguosha.cn/storage/uploads/images/aofdzET6sdBLNR4y2bC3sMQ3ful9w2Ij87qpe4sR.png)核名，沿用 [H3 的 18 名标准将交集](https://github.com/Hubujiu/OpenSha/blob/ccbddd3ef07d641a6e3ae31799365557ababcb29/engine/contest/s12.ts)，每次仅追加一位。名单不证明当前赛季资格或当时的完整技能修订，试点只运行本地经典版，未实现联机、排名或积分。

| 独立回执 | 版本及修订 | 种子 / 终局步数 | 应用入口与补充证据 |
| --- | --- | --- | --- |
| [SP蔡文姬](ranked/msgs-3807-classic.json) | msgs-3807-classic @41430 | 17 / 118 | 默识冷启动后确认。陈情弃牌成桃与未成桃、默识第一次和第二次均有实局记录。公开事件与 [H3 隔离证据](https://github.com/Hubujiu/OpenSha/blob/c962f6d39e308c6dacb9a1e711a7cf9bf022eaec/docs/tasks/hero-bundles/acceptance/msgs-3807-classic.json)的 8 个序号一致。 |
| [界吴懿](ranked/msgs-12409-classic.json) | msgs-12409-classic @35968 | 4 / 162 | 奔袭实付、距离和追加目标，另测放弃、伤害摸牌和未造成伤害。 |
| [谋郭攸之](ranked/msgs-17464-classic.json) | msgs-17464-classic @40681 | 4 / 136 | 裨阙查看、赠牌与补牌。忠纯归还、放弃、错误接收者和错牌拒绝。种子 17 另取 21 步前缀验证归还后立即使用。 |

两份新增交付 JSON 按身份记录的原始 SHA-256 核对，只保存来源与文本。全部七版共 1,035 步终局、153 步前缀，拒绝 39 个 Lean 反例。60 个公开技能事件均缺已审批录音。每版的完整命令和候选只留在本机，CI 输出摘要、公开事件和拒绝凭证。SP蔡文姬新增的 Lean 投影验证已记录的私有窗口、指令、支付和效果，未证明生成端不会漏记整个窗口。

运行 `cd formal && lake build` 后回到仓库根目录，执行 `node tools/verify-ranked.mjs`、`nsh test tests/ranked-pilot.test.ts` 和 `nsh test RankedPilot.test.tsx`。新三版应用测试各自在临时构建中开启 content/ranked.ts 的 enableRankedPilot 并单独设置 rankedVersion，种子 4 选第三个候选。使用 `--target web --browser /usr/bin/chromium --filter '[sk-3809]'` 复验默识，奔袭和裨阙分别替换为 sk-12410、sk-17496。全部版本待独立验收，缺真实语音播放、立绘授权及最终卡位。

## 初始四版历史证据

四人都有移动版官方排位将池记录。下表按公告的「将池修改」核对姓名，日期为公告发布日。公告只列当期增减，未附武将页号、技能修订或完整赛季将池。

| 排位赛季 | 官方公告 | 与四人有关的变动 |
| --- | --- | --- |
| 2023 S2 | [2023-01-31](https://www.sanguosha.cn/pc/news-detail-1426.html) | 换上王濬，移除羊祜 |
| 2023 S6 | [2023-05-31](https://www.sanguosha.cn/pc/news-detail-1529.html) | 移除王濬 |
| 2024 S2 | [2024-01-29](https://www.sanguosha.cn/pc/news-detail-1756.html) | 新增裴秀 |
| 2024 S5 | [2024-04-30](https://www.sanguosha.cn/pc/news-detail-1826.html) | 移除羊祜 |
| 2024 S9 | [2024-08-29](https://www.sanguosha.cn/pc/news-detail-1900.html) | 新增羊祜 |
| 2025 S4 | [2025-03-28](https://www.sanguosha.cn/pc/news-detail-2037.html) | 新增界张嶷 |

这组公告不是连续的赛季记录。每人曾经入池可以分别证实，四人同季可选、现在仍可选和首次入池时间都不能由此推出。尤其不能把王濬换上与羊祜移除记作两人同季新增。

## 版本核对

比对移动版 BWIKI 武将和技能页的页号、修订、所属武将及经典正文，与 OpenSha `ca66575` 的 [交付记录](deliveries/)、[试点注册](../../../standard/hero-pilot.ts) 和 [生成数据](../../../engine/generated.ts) 对照。表中版本键内的数字是武将页号，技能后依次为技能键和技能页修订。执行时按完整的 `版本键/技能键` 归属。

| 武将 | 版本键 | 武将页修订 | 技能一 | 技能二 |
| --- | --- | ---: | --- | --- |
| [王濬](https://wiki.biligame.com/msgs/王濬) | [msgs-4743-classic](deliveries/msgs-4743.json) | 35663 | [筑舰](https://wiki.biligame.com/msgs/筑舰) sk-4744 / 10569 | [断索](https://wiki.biligame.com/msgs/断索) sk-4745 / 28522 |
| [裴秀](https://wiki.biligame.com/msgs/裴秀) | [msgs-4367-classic](deliveries/msgs-4367.json) | 33910 | [行图](https://wiki.biligame.com/msgs/行图) sk-4369 / 29424 | [爵制](https://wiki.biligame.com/msgs/爵制) sk-4368 / 29425 |
| [界张嶷](https://wiki.biligame.com/msgs/界张嶷) | [msgs-13237-classic](deliveries/msgs-13237.json) | 38562 | [怃戎](https://wiki.biligame.com/msgs/怃戎/界张嶷) sk-13244 / 43078 | [矢志](https://wiki.biligame.com/msgs/矢志/界张嶷) sk-13241 / 40718 |
| [羊祜](https://wiki.biligame.com/msgs/羊祜) | [msgs-3670-classic](deliveries/msgs-3670.json) | 38095 | [明伐](https://wiki.biligame.com/msgs/明伐) sk-3674 / 11379 | [戎备](https://wiki.biligame.com/msgs/戎备) sk-3676 / 11375 |

- 王濬的交付记录以武将页核对断索，未写技能页修订。本次取回独立技能页 4745，修订 28522 与武将页的经典效果一致。保留「濬」字，不按同音姓名匹配。
- 界张嶷武将页另列历史怃戎，曾限制连续对同一目标安抚，谋弈分支也有差异。固定版按独立技能页 43078 的四分支执行，不能加入旧限制，不能换成普通张嶷。
- 所核公告及八个技能页均未列排位特化文本。裴秀页的王者之战标签、羊祜页的排位奖励皮肤，都不能用来判定排位技能版本。公告与图鉴之间按明确武将名和界限突破标识对应。选用仓库固定经典版是本地实现选择，无法证明当年客户端逐字采用今天所核的修订。

## OpenSha 基线范围

在 `ca66575`，[双人排位入口](../../../standard/contest.ts) 构造 `contest-1-pairs`，按先手起算的一、四座同队，二、三座同队。[发将](../../../engine/contest/opening.ts) 从通用 `roster` 洗牌，每席三名候选，[校验](../../../engine/contest/check.ts) 也以该表检查名称与重复。上述四个版本在独立的 `pilotRoster`，经 `pilotIdentity` 接入身份试点，基线的普通排位没有自动导入它们。

若在本地双人排位中接入四版，可标明「历届入池武将，采用本地经典版规则」。将池变化需落实到场景、发将、校验与存档恢复，不能靠显示名或图鉴导航开放。历史入池记录不适用于其他竞技模式，也不能据此宣称还原了官方赛季的完整将池、匹配、段位或奖励。

## 本地双人排位验收

基于 #24 已通过 [OpenSha CI](https://github.com/Hubujiu/OpenSha/actions/runs/52104841785) 的 `ca6657584d0e988b6cbda1718da7e74c4657b2f7`。保留默认 25 将、原有的「对决 → 双人排位」与旧档。独立试点使用原版规则包，在 `content/ranked.ts` 将 `enableRankedPilot` 设为 true，`rankedVersion` 选择上表一个精确键，进入同一双人排位入口。每局只向 25 将增加所选一版，先洗将再私发三选一，无法保证本人拿到。自定义规则包与试点同时开启不受支持。关闭试点仍能读回独立场景存档。无联机、积分或额外奖励。

- 使用 `rankedPairs(versionKey)` 创建场景，复用身份线的 pilotGeneral 校验技能列表、性别、势力和体力。王濬、裴秀、羊祜沿用四势力中的群。排位资格在 Lean 的 Ranked.versions 显式维护，`node tools/verify.mjs --generate` 同步 engine/contest/ranked-versions.ts。新增身份版本不会自动进入排位。
- 同一测试策略只读行动者视图。运行 `cd formal && lake build` 后回到仓库根目录执行 `node tools/verify-ranked.mjs`。王濬种子 1，裴秀、界张嶷、羊祜种子 5，共 4 局 619 步。每局验证两项技能公开来源、完整结算和恢复。批量驱动运行 21 条篡改反例。原始轨迹包含私有手牌与候选，只保存在忽略目录 .nsh/verify 内。可用 `node tools/verify.mjs --save FILE` 复验中途或终局存档。
- Lean 以种子复算先手、洗将和候选，检查选将下标、队形、生命及实体牌账本、终局和共享技能选择。两份投影逐步对齐席位、体力、牌区与命令，身份字段使用无身份值 4。原身份验证仍要求真实身份。并未证明每个技能的全部触发组合或客户端随机数的完备性。
- `nsh test tests/ranked-pilot.test.ts` 覆盖过期与越席拒绝、取消无消耗、双方密选、限制出牌、解除连环和队友补牌。应用复验用 `nsh test RankedPilot.test.tsx`，可追加 `--target web`。仅选择必要入口验证，不新增 UI 布局、素材或音频。未验收原生 Windows 客户端。

### 四份独立回执

[王濬](ranked/msgs-4743-classic.json)、[裴秀](ranked/msgs-4367-classic.json)、[界张嶷](ranked/msgs-13237-classic.json)、[羊祜](ranked/msgs-3670-classic.json) 各以独立局的公开事件核对技能、来源和台词地址。每个主动技能尝试过期、越席和错误版本操作，要求拒绝且状态不变。首个公开技能后读档续打，终局再复验。界张嶷另有三个真实前缀，羊祜另有明伐拼点胜利及取牌前缀，合计 132 步。前缀独立交给 Lean，未计入终局数。更新回执使用 `node tools/verify-ranked.mjs --write-evidence`，正常验证逐字比较并在 .nsh/ci/reports/ranked 输出副本。

应用实测逐个设置上述版本键，在开启试点的独立副本中运行 `nsh test RankedPilot.test.tsx --target web`。对应版本由大厅新建，王濬种子 2139，其他三人种子 5。比较首次存档、退出继续，分别点击断索、爵制、怃戎、戎备。其余版本用各自存档恢复。未开启时仅普通将池走大厅。

四版均为开发中。App 只在确认新动作后按公开版本、拥有技能、来源及分支查询审批目录，恢复和取消不补播。当前目录为空，缺音事件没有进入设备播放。历史清单地址和哈希仅供追溯，不能证明存在可用录音或已获授权。尚待录音逐句听审、实际发声与字幕同步、立绘授权和实机卡位、独立复核。身份场另按其版本记录验收。

排位分支后续固定同步 [#24 的 b781e81](https://github.com/Hubujiu/OpenSha/actions/runs/52108181053)，复用该提交的 pilotSpeech 和设备播放队列。逐个公开事件检查拒绝状态、旁观席可见性、隐将及错误归属静默，同一窗口重复观察与恢复后均无重复事件。运行回执另含候选提交、交付原始 SHA-256、拒绝前后与恢复前后的状态摘要。每版私有终局轨迹位于 .nsh/verify/<版本键>.ndjson，文件摘要随运行回执保存，轨迹不得放入公开报告。上述运行回执只提供开发证据，独立评审仍须按 #41 的候选、授权及听审要求签收。

## 生命周期与技能事件分别复验

同步 [#24 的 bfd17db](https://github.com/Hubujiu/OpenSha/actions/runs/52114961883)，按 [QA 迁移用例](https://github.com/Hubujiu/OpenSha/blob/59014f4d1117e121f1b4ad2e93a2e13112e90d3d/docs/hero-voice-ranked-migration.patch) 在统一驱动中分别核对首席与实际拥有者。原技能序列在筛选 skill 后仍逐项比对。实际拥有者登场和结算仅按本人视角取址，阵亡另核其他席可见，错误归属、隐藏与恢复不重播单测。运行报告 ranked.lifecycle、additional 和 prefixes 的生命周期条目与技能分开计数。十个终局实测 10 次登场、6 次阵亡、4 胜与 6 负，五个前缀另有 5 次登场。没有和局样本。上述 31 次和 89 次技能均缺已审批录音，不证明设备播放或字幕同步。

## 第十版 · 界周仓历史排位

[界周仓独立记录](ranked/msgs-2973-classic.json)使用经典版 msgs-2973-classic 修订 27963，忠勇 sk-4835 修订 38853。[2025 S2 公告](https://www.sanguosha.cn/pc/news-detail-2000.html)将池新增界周仓，[2025 S7](https://www.sanguosha.cn/pc/news-detail-2087.html)移除。按姓名确认历史入池，沿用 25+1 本地试点，未据此认定当前赛季或还原历史技能修订。同步 [#24 ee6c05f](https://github.com/Hubujiu/OpenSha/actions/runs/52115906403)。

在仓库根目录执行 `(cd formal && lake build) && node tools/verify-ranked.mjs`，再执行 `nsh test tests/ranked-pilot.test.ts`。种子 5 私选第一位，windowDecision 策略 1 的 61 步终局验证收杀、赠闪、追加出杀与一次性增伤。策略 0 和 2 分别取 50 步前缀验证取闪、取闪赠杀。Lean 按实际应闪的实体、杀的材料、领取者、选择序号和禁用状态核对。另测放弃、私选、错误席位和过期拒绝。前九版的 10 局与 5 段前缀逐条对照 73cad86 不变。

在独立构建将 content/ranked.ts 的 enableRankedPilot 设为 true、rankedVersion 设为 msgs-2973-classic 后，执行 `nsh test RankedPilot.test.tsx --filter '[sk-4835]'`，Web 加 `--target web --browser /usr/bin/chromium`。从对决进入双人排位，选将、退出继续、雷杀第一号对手并获得闪。仓库默认开关保持关闭。

界周仓本次 10 次技能触发、3 次登场、1 次胜利均缺审批录音。已补负局、和局台词草案，无阵亡、负局或和局实局样本。播放、同步字幕、听审、立绘授权及独立验收待核。

## 第十一版 · 谋黄忠历史排位

[谋黄忠独立记录](ranked/msgs-3525-classic.json)固定 msgs-3525-classic 修订 38004，蜀，烈弓 sk-3527 修订 38711。沿用 [H2 原始交付](https://github.com/Hubujiu/OpenSha/blob/e52910d2c9d97b9949ca24610c671cbd10d57b5a/docs/tasks/hero-bundles/deliveries/msgs-3525.json)及其 SHA-256。该交付保留当时仅有身份资格的结论，本次另依据[移动版官方 2022 S9 排位赛将池换上谋黄忠](https://www.sanguosha.cn/pc/news-detail-1302.html)，以姓名确认历史入池。在 [#24 b8b304a](https://github.com/Hubujiu/OpenSha/actions/runs/52117570983) 上复用当前经典版技能，采用独立 25+1 本地池，不认定当前赛季资格或复原当年的技能修订。

复跑命令为 `(cd formal && lake build) && node tools/verify-ranked.mjs` 与 `nsh test tests/ranked-pilot.test.ts`。种子 5 首席选第一位，decide07 走完 62 步。第 10、39、55 步分别确认零张、一张、两张亮牌的烈弓。第 38 步存档对比放弃和发动，检验同花色实体闪及转化闪禁用、异花色闪可响应、结算清除记录。第 54 步存档验证两张匹配亮牌增伤。种子 37 第 17 步对照装备武器前后的火杀转化。Lean 验证选将、转移、终局、烈弓选择窗口和亮牌上限，拒绝放弃仍亮牌、非法选择和错置铁骑窗口。花色及具体伤害以引擎实局断言核对。

在独立构建将 content/ranked.ts 的 enableRankedPilot 设为 true、rankedVersion 设为 msgs-3525-classic，执行 `nsh test RankedPilot.test.tsx --filter '[sk-3527]'`，Web 追加 `--target web --browser /usr/bin/chromium`。大厅选将、退出继续、无武器雷杀按普通杀指定第一号对手、确认烈弓。仓库默认开关保持关闭。

三次技能和登场、胜利各一次均缺审批录音，未证实实际播放与字幕同步。无阵亡、负局和和局实局，已补负局、和局台词草案。立绘只有来源哈希，授权、分层、卡位、Windows 原生和独立复核待验。

## 第十二版 · 谋马超历史排位

[谋马超独立记录](ranked/msgs-3521-classic.json)固定 msgs-3521-classic 修订 38176，蜀，马术 sk-3522 修订 23556，铁骑 sk-3523 修订 43453。保留 [H2 原始交付](https://github.com/Hubujiu/OpenSha/blob/e52910d2c9d97b9949ca24610c671cbd10d57b5a/docs/tasks/hero-bundles/deliveries/msgs-3521.json) 并核对身份记录的 SHA-256。[移动版 2023 S7 官方排位公告](https://www.sanguosha.cn/pc/news-detail-1552.html)正式将池换上谋马超。按姓名核定历史试点，使用 [#24 2b154b0](https://github.com/Hubujiu/OpenSha/actions/runs/52118628615) 的经典版规则和独立 25+1 本地池，未认定当前赛季或当时技能修订。

在仓库根目录执行 `(cd formal && lake build) && node tools/verify-ranked.mjs` 和 `nsh test tests/ranked-pilot.test.ts`。种子 5 首席选第一位，decide07 方案 1、防备 0 完成 133 步。方案 0 配防备 0、1 分别走 12、13 步前缀，核对被识破和随机取牌。三份回放第 4 步实测马术使 0 到 2 席距离为 1，反向 2。静默查询记录在 silentQuery，禁止计作播音。Lean 校验选将、双方私选顺序、指令与结算，拒绝放弃后仍进入谋弈、跳过私选及非法防备。引擎另测选择不可见、放弃可闪、识破仍禁闪及龙胆、过回合恢复、摸二和暗取手牌。

独立构建仅在 content/ranked.ts 中开启 enableRankedPilot，设置 rankedVersion 为 msgs-3521-classic。执行 `nsh test RankedPilot.test.tsx --filter '[sk-3523]'`，Web 加 `--target web --browser /usr/bin/chromium`。从对决进入双人排位、选将、退出继续，雷杀对面第二号座位，发动铁骑并选扰阵疲敌。仓库默认关闭。

本版 7 次铁骑触发、3 次登场、1 次阵亡和 1 次团队胜利均缺获批录音，马术持续修正不发声。终局样本中第 124 步谋马超阵亡，第 133 步己方获胜。已补负局与和局台词草案。仍缺负局及和局样本、立绘授权及实机卡位、实际播放和同步字幕、Windows 原生验证、独立复核。

## 十二版公开结算台词核对

后续[十二版逐局复验](ranked-results.md)已补齐全部胜负局和阵亡样本。以下及此前各段的样本缺口按原提交记录。本地排位平局不可达。

[排位补充台本](ranked-result-lines.json)为界吴懿、界张嶷、谋郭攸之、界周仓、谋马超、谋黄忠各补两句原创草案。其余六版沿用交付原文，原始交付文件及哈希保持不变。运行 `node tools/verify-ranked.mjs` 核对每版各有一条 loss 和 draw，地址固定为该版本键、结算类型、sourceId 为 hero、branchId 为 base。引擎按本人所属队伍的公开赛果路由，阵亡不等于落败。地址齐备不代表两种赛果均有实局。没有平局实局。所有补句未录音、未审批，仍待字幕复核、真实播放及听审。

## 第十三版 · 界郭嘉 2026 S12 独立排位

[独立回执](ranked/msgs-2048-classic.json)固定 msgs-2048-classic 修订 34830；天妒 sk-3570 修订 20154、遗计 sk-3572 修订 28315。采用 [H4 原始交付](https://github.com/Hubujiu/OpenSha/blob/6d14fec44d0359e42f0d26a6db747c6db7de1bcc/docs/tasks/hero-bundles/deliveries/msgs-2048.json)，核对 SHA-256 `b88bd13424a27f6344e81f26b40cb944c2c70faade52199db523c46ead295e8a`。官方 [2026 S12 公告](https://www.sanguosha.cn/pc/news-detail-2438.html)（2026-11-30）的[正式池图](https://www.sanguosha.cn/storage/uploads/images/aofdzET6sdBLNR4y2bC3sMQ3ful9w2Ij87qpe4sR.png)界限突破部分第三行第三列为界郭嘉；另有标准郭嘉，二者不得混同。此为历史按名试点，未证明当前赛季资格或当时完整技能版。沿用原18个标准将，独立加一位，不替换此前十二版。

`(cd formal && lake build) && node tools/verify-ranked.mjs`。种子0首席第三位，121步胜局；种子20第二队座位2，242步负局并阵亡。两局都实际经过天妒、遗计摸牌和赠牌。第24、25、34、75步之前独立重放四个真实可选分支，分别核对留牌/放弃继续赠牌、放弃摸牌和放弃天妒。Lean 对这批数据校验判定结果归属、两张摸牌数量、手牌与合法赠牌目标、最多两次赠牌及取消后不转移；另拒绝错判定牌、取消仍摸、错人、错牌和伪第三次赠牌等反例。此为有限轨迹检验，非任意主机遗漏全部触发的完整证明。原十二份公开回执保持不变。

`nsh test tests/ranked-pilot.test.ts`；本地隔离构建可在 content/ranked.ts 临时开启 enableRankedPilot 并指定 msgs-2048-classic，执行 `nsh test RankedPilot.test.tsx --filter '界郭嘉'`。默认关闭。天妒及遗计全部技能地址、登场、阵亡、胜/负/和原创台词均已记录，没有批准录音。没有平局实际样本，未证明媒体授权、分层素材、实机卡位、真实播放、字幕同步、独立复核或联网排名服务。

基线 b6e8239 在隔离目录用相同新版 Lean 复跑：旧13个完整轨迹文件及旧9个前缀记录逐字节与本候选一致，原十二份公开回执零修改。候选排位全套15个终局2,056步、13个前缀440步，拒绝65个反例；基线为13个终局1,693步、9个前缀278步，拒绝57个。目标规则测试22/22、开启本地试点后 NSH headless 应用选将及恢复实际私选用例1/1通过；不是原生或Web实机验收。

## 第十四版 · 界典韦 2019 历史排位

[独立回执](ranked/msgs-1065-classic.json)固定 msgs-1065-classic 修订35226、强袭 sk-4656 修订20696。[2019-08-30 第21赛季官方公告](https://www.sanguosha.cn/pc/news-detail-665.html)列入界典韦，[2019-11-28 第24赛季官方公告](https://www.sanguosha.cn/pc/news-detail-717.html)移除；2026 S12标准典韦不是界典韦。仅证历史入池，不推出当时技能版本或当前资格。基于 I4 固定 f91e607ad49d74ba94abfaa795f06accf8a9f518，沿用独立25+1池。原始交付 [H4 #57](https://github.com/Hubujiu/OpenSha/blob/6d14fec44d0359e42f0d26a6db747c6db7de1bcc/docs/tasks/hero-bundles/deliveries/msgs-1065.json) 的 SHA256 为 `b277e1d39a75bf6b4c3cdc236bf087bc1689c11d27f9a2b6c9d4bbaffbf6aecc`。强袭 [经典版规则页](https://wiki.biligame.com/msgs/index.php?title=强袭/界典韦&oldid=20696)固定独立修订。

种子37首席胜局71步，种子22首席负局且阵亡82步，两局均实际包含失去体力、手中/装备武器支付（分别以物理卡146及137记录）。种子37第38步私选放弃，39步前缀实测不扣体力、无事件。Lean 重建活人、支付后的距离和武器拥有、按目标锁定、当步支付与伤害，对错误付款选项、取消仍支付、目标限制清除/错目标、改版场次或非法索引拒绝；仅验证观察到的立即结算窗口，未覆盖所有濒死延迟支付或漏报触发。排位全套17终局2209步、14前缀479步、拒72反例；原I4 15终局及13前缀记录全部逐字节不变，原十三份公开回执零修改。NSH 规则23/23，H4独立规则7/7，开启候选的真实应用headless选将/恢复两支付1/1，通过类型检查。默认不开启。全部公开强袭事件及结算语音无审批录音，待立绘授权/分层/卡位、终局平局样本、实际播放及独立审核。

## 第十五版 · 界荀彧 2019 历史排位

[独立回执](ranked/msgs-2153-classic.json)固定 msgs-2153-classic 修订34070，驱虎 sk-4658 [经典版修订38637](https://wiki.biligame.com/msgs/index.php?title=驱虎/界荀彧&oldid=38637)，节命 sk-4660 修订20702。原始 [H4 #57交付](https://github.com/Hubujiu/OpenSha/blob/6d14fec44d0359e42f0d26a6db747c6db7de1bcc/docs/tasks/hero-bundles/deliveries/msgs-2153.json)核SHA256 `45de611dc55b34548bea9b8f8065f99ed44b3d659d3dd6fdbf03a10ac3357124`。[2019-08-30 第21赛季正式排位公告](https://www.sanguosha.cn/pc/news-detail-665.html)明确换上界荀彧，2026 S12普通荀彧另属一版；证明历史按名入池，不证明当时经典技能修订或当前资格。固定上一候选2fe7f0f547f2d967ec0b99a70df269e98f1b8470，独立25+1场，不改变此前14个池。

种子5首席293步负局且阵亡，驱虎未赢/赢、节命摸牌/加摸四支均真实触发。种子17策略1首席133步胜局且存活，两技均触发。真局种子5的42步驱虎放弃、46步节命放弃、46步指定第三座位摸后恰达上限不加摸形成43、47、47步前缀。Lean 以只在该准确版出现的私有可选拼点字段核选将、目标资格、私选本人及对手物理牌、严格大于比较及双付款、合法受伤者和按摸后上限追加一张；拒错双方选择、提前进入受伤者窗、错受伤者/摸牌者及取消仍摸等。有限实际轨迹见证，不声称涵盖任意濒死延迟、漏报整个窗口或所有其他技能组合。NSH规则24/24，H4规则7/7，开启候选实际应用headless选将、冷恢复驱虎选择与节命两次触发1/1通过，类型检查通过。默认关闭。排位全套19终局2635步、17前缀616步、拒81反例；原17终局与14前缀记录逐字节一致，14份原公开回执零改。全技能地址与原创生命周期字幕草案保留，但全部缺已审批录音，待真实播放/字幕同步、立绘授权/分层/实机卡位、平局样本、原生/Web实机及独立审核。


## I7 李通：2018 历史名单候选（尚未验证）

2018 年第五赛季（5 月 1 日至 6 月 1 日）[官方将池变更](https://www.sanguosha.cn/pc/news-detail-406.html) 明确换上李通；[2020 S1](https://www.sanguosha.cn/pc/news-detail-736.html) 移除。原 H3 C22 已认领 [经典版 8111、推锋 38875 的交付](https://github.com/Hubujiu/OpenSha/blob/06619b3713692cf74240b2b2594794b7b22cd968/docs/tasks/hero-bundles/deliveries/msgs-3990.json) 明确 2026 S12 未入池。本地沿既有历史 25+1 模拟场景，非还原2018完整池/手牌细则，也非现行排位资格；默认不开启，与此前15个历史场景独立。原身份实局和音画缺项不变。

本分支仅代码候选，Dot 云机不可用，未运行新候选实际对局、NSH、Lean或应用。新增历史版本绑定、精确排位附件区权限、Lean同座位物理转移约束；现有推锋只扩展已认证pairs，身份逻辑保留。定向核验通过有界种子搜索真实选将，至少观察到store和release、分别胜负和放弃，再由既有驱动进行整局及回放、恢复、隐藏、错席/过期、公开音源和篡改反例核验。Lean仅对观察到的物理入锋动作约束，不证明遗漏整个触发或所有多点伤害。未生成固定逐版回执前，CI报告仅是待人工复核候选，不能当作已验收。若CI失败，按实际失败修复，不降低旧15版回执的比对门槛。

复验：`node tools/ci.mjs code proof`，之后检查 `.nsh/ci/reports/ranked/msgs-3990-classic.json`，独立复核实际案例并固定回执。语音授权、实际发声、卡位、应用实际选将与技能操作及独立签收仍待。


## I8 糜竺：2021 S1 历史候选（尚未验证）

[2021 S1 官方名单](https://www.sanguosha.cn/pc/news-detail-939.html)明确换上糜竺；[H1 C16/09固定交付](https://github.com/Hubujiu/OpenSha/blob/e029a521e98baf30fbf89b5d1f3b2aa5c7028e69/docs/tasks/hero-bundles/deliveries/msgs-2762.json)为经典版26947、资援21577、巨贾19287。25+1独立本地双人历史试点，未证明现行资格或2021全将池完整还原；默认关闭。

复用原生资援实体牌13点组合、动态手牌上限、已有Lean giftWalk，巨贾仅新增认证pairs首轮入场入口，不改其他角色普通发牌顺序、原身份或老16版场景。以真实选将和对局搜索胜、负、满血受赠、实际回复、装备离区付款及取消，全部候选选择由固定引擎和公开合法操作决定，不借身份种子/回执。Lean校验17张基础发牌后追加的本人上限数量以及后续giftWalk转移、回复和限次；新反例覆盖错误收牌、限次消失、开局错座。未跑本候选代码/Lean/应用，新候选活体行为和详尽回执仍待。#85李通固定代码/Windows完整proof已成功，但原CI未上传逐局明细；不得凭新分支制造旧详细receipt。现有15份正式开发回执仍逐字比较。


## I9 吴班：2026 S3 历史候选（未验证，依赖 I8）

[2026 S3 官方正式2v2将池变更](https://www.sanguosha.cn/pc/news-detail-2264.html) 第83–89行明确新增吴班；[H1 C16/09固定交付](https://github.com/Hubujiu/OpenSha/blob/e029a521e98baf30fbf89b5d1f3b2aa5c7028e69/docs/tasks/hero-bundles/deliveries/msgs-13406.json) 经典版41760、进讨36700。单独25+1历史本地候选，不代表S12或当前赛季、不还原2026 S3全池；默认关闭。原有标准场及原身份试点规则不变。

复用原生进讨和4条已绑定规则，只有认证本版pairs注入wuPack。Lean新核本版精确规则包及实观直接杀计数，避免用普通距离延长或他将继承规则；并不证明所有强制用杀、连环伤害组合。有界真实选局需胜负、远位合法杀、目标持闪首杀不中断、次杀可闪/放弃后实际两点伤害；后两支使用真实恢复分叉前缀，所有原16+I8候选重验。反例改包、抹计数、自杀错目标。无音画新增、真实交互/独立媒体验收仍欠。本候选尚未运行，I8失败须先修基础后再审，不以未证候选计交付。

I8标准托管CI run 52142231167 在独立基础候选上成功（17:11:57 UTC），但本累计候选尚未执行；上一候选细分局数和摘要仍须以实际日志/报告为准。

I9 首次托管CI run 52143606519（head f7f68961）code829/829，真实host吴班找到seed5/1、终局74/212步和4个真实前缀；但Lean ranked-prefix在**第20条（1基，第一个吴班前缀）**拒绝，不计proof完成。具体源码合同不匹配：竞赛的 loadPack(true, source) 将标准8条与4条进讨规则拼合再按ID排序，原新增Lean判断却把整本与仅4条相等。修正为标准库+四条完整等值，定理固定严格递增12条ID（1–8、134081–134084）；native测试读取实际host完整book并与源标准+精确wuPack排序核对。原错误包负例保留，另加删除标准条、篡改标准条、额外条、错序拒绝；全部实际胜负/远杀/首杀/次杀fork和旧回归不减。修订候选须重跑标准CI确认，未单独本地执行。

## I10 毛玠：2024 S1 历史候选

[2024 S1 官方名单](https://www.sanguosha.cn/pc/news-detail-1722.html) 明确新增毛玠（不混崔琰毛玠）；[H2 C21 固定交付](https://github.com/Hubujiu/OpenSha/blob/196384e1c0861a3f55653dcc8fce0f68de568247/docs/tasks/hero-bundles/deliveries/msgs-2828.json) 经典38309、秉清43375；原历史测试服迎奉不接入。独立25+1本地历史候选（非当年全池复刻、非现行资格），默认关闭。原18版与所有原身份不变。缺失loss/draw两句仅新增原创待审文本，审批录音仍为空。

复用现有秉清真实结算：使用时记花色、对应使用结算完按2/3/4种花色出私有菜单。新增仅认证本版pairs的guard、旧18不出现的可选私有投影。Lean候选在标准书内复构选项顺序、盲弃与本人的实体牌来源、实际摸牌与伤害、拒绝取消仍发生动作，核同阶段直接使用的物理花色至少累积、精确可选目标及不同花色数量；不是所有嵌套/强制用牌及整个触发不漏报证明。负例包括错选实体、伪造花色数、取消伤害仍打、错历史scope。额外native测试从真实seed5恢复私有菜单确认盲弃、本人明确手牌及静默取消。

自有Dot本地 Node 24.24.0 的 `node tools/ranked-mao.mjs` 实际退出0；`node --check tools/verify-ranked.mjs` 与 `git diff --check` 通过。按真实引擎核对标准8条整本书、实际frame菜单顺序、花色累积与支付；另在固定上代吴班实际newMatch确认原12条完整有序。结果仅host，不是Lean证明或正式整将验收：

|种子/座位|终局|步数|秉清事件|恢复窗口|阵亡|hostProjection SHA256（不是Lean轨迹摘要）|
|---|---|---:|---|---:|---|---|
|5/0|胜0|63|摸2、弃1、伤1|4|否|381c869c4a067ed29f7a24b3637b7e2ecd7a08ac1c29181eef4ede3d41cdc447|
|1/3|负1|67|摸1、弃1、伤1|3|是|7489de9842f3068720847a1e34af3c2a820bb0f1b350c8ef6e554d2ae146c614|

seed5 第60步实际菜单的盲弃、自己明确手牌、放弃3种独立前缀各61步；选项私有、错席/过期/越界拒绝、恢复状态相等、放弃无新事件/移牌。不会公开私有牌局。H2交付原字节Git blob fb759710d9bd6cdc9b29d5631bdde75faf640139、文件SHA 1e639eda204852f0a81b74166100154ed8d7edea0977cf6651d15792008aea4e，原资料未改。尚欠独立Lean完整验证、实际应用互动、音画授权/实播及独立署名；本地试点不代正式验收。
同一候选本地NSH 0.9.0（24aaed6）实际 `nsh check` 通过（首次新增测试缺GameEvent类型收窄，修正后重跑），`nsh test tests/ranked-pilot.test.ts --jobs 2` 25/25、5.7s（含新毛玠私有菜单/恢复应用session测试），`nsh test tests/gifts-pilot.test.ts --jobs 2` 3/3、1.4s（保留原糜竺、马忠、毛玠身份回归）；未重建Lean，未实点用户应用。工具二进制只读复用，测试输出在独立工作区。

## I11 邓芝：2020 S12 历史候选

[2020 S12 官方正式将池](https://www.sanguosha.cn/pc/news-detail-920.html)明确换上邓芝；[2021 S2](https://www.sanguosha.cn/pc/news-detail-954.html)明确移除。[H1 C15/08固定交付](https://github.com/Hubujiu/OpenSha/blob/b7ac5047c9f04f80c84da2309c3824680e59c969/docs/tasks/hero-bundles/deliveries/msgs-2797.json) 经典37907、急盟29215、率言21026，原资料Git blob c36e8d076ffbc12ef76667efce300140d8610562、SHA256 0a8539bfc36f6034bf3aaf7a113283cdab3edb07e43944c0c504e91953c6358e 保持精确一致。H1只有交接图像摘要，没有独立原始图像复核，报告明确区分，不复制音画。独立本地25+1历史试点默认关闭，不是当年全池复刻，也非当前赛季资格。

仅精确认证的邓芝pairs允许共享B绑定，训练/原身份及其余B版本不放宽，零值队伍胜也不能在终局重新绑定。原19版不动。现用只对本版排位出现的私有急盟菜单/目标/已选/数量投影，在Lean候选重构实体盲手牌/明确装备与按体力返还各步；率言复用已有Closing.Required约束公开本手牌后供给者私选及强弃重算；不声称完整触发漏报、任意嵌套或附加规则。负例错入手来源、返还目标、自选牌、供给者牌及擦除强弃数量。

自有Dot Node24.24.0 `node tools/ranked-deng.mjs` 实际退出0；实际host规则书8条、返回投影与物理来源、公开手牌事件、私有选项、错席/过期/越界与恢复一致。新增3个真实终局共331步、10技能事件；23个技能窗口恢复，另终局恢复。全部本人阵亡（队友可最终胜）。两个取消前缀 seed1@58 急盟、seed9@19 率言，静默无新技能或转移，率言取消仍进入正确强弃。

|种子/席位|终局|步数|技能|恢复窗口|hostProjection SHA256（非Lean轨迹SHA）|
|---|---|---:|---|---:|---|
|9/1|胜1|81|急盟1、率言1，盲取返1|4|08eb39b3dba62e2758341cdd15c0e5315467f2ab80cf603fbb404f07e18b66e8|
|1/3|负1|138|急盟2、率言2，装备获取与盲取返1|8|a7e02b2d8cf5f8aee179a5fdcaabd50503e27d294f43c64942193d99bf0b1eff|
|4/3|负1|112|急盟3、率言1，返3/2/1|11|2f56d6299042a1521c8c78f51c60c2aa2e9bf7ca4def02140dd845b7601e6465|

同一候选 `node --check tools/verify-ranked.mjs`、`git diff --check`、NSH0.9.0（24aaed6）`nsh check`通过（首次新增测试重复已有decide07导入，已修正；NSH只接受单路径，改依次运行）。排位26/26 5.5s（实际恢复3张未完成的返还）、原邓芝身份2/2 446ms、共享B原9/9 922ms（含傅佥/谯周与未授权contest拒绝）。未本地重建Lean，需一次标准完整code/proof；尚欠交互应用、音画授权/实播、独立签收。不入库私人对局。

## 赵统赵广 · 2019 第14赛季历史试点
[2019 第十四赛季](https://www.sanguosha.cn/pc/news-detail-538.html)列入赵统赵广，[2021 S3](https://www.sanguosha.cn/pc/news-detail-967.html)明确移除。经典 24282、翊赞11385、龙渊29236；[H1 固定交付](https://github.com/Hubujiu/OpenSha/blob/b7ac5047c9f04f80c84da2309c3824680e59c969/docs/tasks/hero-bundles/deliveries/msgs-2468.json)原blob ce8dd07bda5103e8cbac15b7b3473585214bb9e1、SHA256 7a41008d0426c0753c8f8582dcd76b8a3e8de2d9d7c6b608b5e3f4231bd51a11。只开放默认关闭的独立本地25+1历史试点，非该赛季完整将池或当前资格。图像交接摘要不等于原始素材独立核验，无授权图像与录音，无真实实播。

## 钟会 · 2026 S5 调整前历史资格
[官方2026 S5常规2v2公告](https://www.sanguosha.cn/pc/news-detail-2304.html)在普通排位将池移除名单中列明钟会，不是界钟会、限时体验或巅峰。仅证明此次调整前曾在池内，不推断首次加入、连续资格、确切旧赛季区间或当前入池。经典33703，权计21164、自立23274、派生排异21173，[H3固定交付](https://github.com/Hubujiu/OpenSha/blob/06619b3713692cf74240b2b2594794b7b22cd968/docs/tasks/hero-bundles/deliveries/msgs-263.json)原blob5b047b063e4bece075be0ffa00cf0d225a86d7e9，SHA256 0fa62bd3e7684d41a0b6917dcdfd120eefa1801a73575a0971c92b09dd7a83d5。仅默认关闭本地25+1历史试点；排异来源严格为自立sk-265，未获原画改编分发权、录音授权或实播验收。

## 杜畿 · 2020 S3 历史试点
[2020 S3](https://www.sanguosha.cn/pc/news-detail-770.html)明确换上杜畿，[2020 S5](https://www.sanguosha.cn/pc/news-detail-807.html)明确移除。经典7577、安东10925、应势38840，[H3固定交付](https://github.com/Hubujiu/OpenSha/blob/06619b3713692cf74240b2b2594794b7b22cd968/docs/tasks/hero-bundles/deliveries/msgs-3776.json)原blob616f25009d41614d6e1484504a2299596069e178、SHA256 c689497a3039c0ce53f1c9ea9a752a95b721cbb9c1e5ff10369aea6c75b7993d。仅默认关闭独立本地25+1历史试点；跨席酬牌身份与实际物理牌严格对应，不泛开放附属区。只承认历史资料与本地试点，不是当年完整将池或当前资格；原画授权、音频与真实播放仍待。

## 戏志才 · 2020 S1 历史试点
[2020 S1](https://www.sanguosha.cn/pc/news-detail-736.html)列为换上武将，[2021 S3](https://www.sanguosha.cn/pc/news-detail-967.html)明确移除。经典22338、天妒20147、先辅26231、筹策20908，[H3固定交付](https://github.com/Hubujiu/OpenSha/blob/06619b3713692cf74240b2b2594794b7b22cd968/docs/tasks/hero-bundles/deliveries/msgs-3956.json)原blob50b66517125cef8d025eac04919dd445937a8832、SHA256 ad74c4a707cd3415a65758dcba38d19e9d3b99f4d17c2a4db00e537182adf417。另[官方英雄技能说明](https://www.sanguosha.cn/pc/hero-detail-215.html)明确先辅受伤的目标必须存活，本历史试点于续窗重查存活，旧身份实现保持待单独复核。仅默认关闭独立本地25+1历史试点，非当季完整将池或当前资格。原画权利、声音实播与独立验收仍待。

## 郭淮经典独立历史试点
- 2019 第18赛季 [611](https://www.sanguosha.cn/pc/news-detail-611.html) 换上郭淮、2019 第21赛季 [665](https://www.sanguosha.cn/pc/news-detail-665.html) 移除。仅证经典历史资格；不宣称当前2026 S12资格或复刻整个2019规则。
- H3 C22 delivery `bc3a2d1938bd60732e8d14a5e502a50cd9ffb1a5:docs/tasks/hero-bundles/deliveries/msgs-2846.json` blob `5c47edbded2a466bd3962a47b1981bf0005e0d59`；SHA256 `d415450d219ccea51060ab8c6f1aa45a83042446dab06ef77d17b53e285a1dbb`。经典33756、精策21358；官方[经典124](https://www.sanguosha.cn/hero-detail-124.html)区别于[界392](https://www.sanguosha.cn/hero-detail-392.html)及[谋607](https://www.sanguosha.cn/hero-detail-607.html)。
- 独立历史排位沿用已接身份合同的出牌阶段实际用牌：重铸、决斗打出的杀及其他人响应不计；实际桃、无懈及闪使用可计。每个公开事件序号一次，出牌阶段结束达到当前体力才可私下选择摸二；撤销、旧命令及越席不发动。身份候选独立，当前分支不新增默认身份入口/其他武将。
- 仅代码及证明试点，素材授权/实卡显示/录音和实际播放/完整武将验收待办。

## 孙资刘放经典独立历史试点
- 官方2019第23赛季[699](https://www.sanguosha.cn/pc/news-detail-699.html)于2019-10-31列换上孙资刘放、2020 S2[758](https://www.sanguosha.cn/pc/news-detail-758.html)于2020-01-31列移除。仅证历届入池，不声明2026 S12当前资格或重制2019整套规则。
- H3 C23 delivery `bc3a2d1938bd60732e8d14a5e502a50cd9ffb1a5:docs/tasks/hero-bundles/deliveries/msgs-1532.json` blob `dd83deeb49a82f03aeb81f239cf8c1d1dd2eb1e4`；SHA256 `682328db48aa69868ff40a5898c63c5d852f9db76e9d12671473f98542fdad5d`、经典41621、瑰藻11576/讥谀11578。官方[经典222](https://www.sanguosha.cn/hero-detail-222.html)独立身份候选不代验排位。
- 仅当前标准本地双人排位独立候选：弃牌阶段结束至少两张且花色全异，选择摸一或者回复一；讥谀私下选择目标及实际物理手牌、禁用同色；黑桃绑定真实状态9和失去体力。再次发动预算须在真实损失、救援或同伴阵亡补偿全部解决后按可实际使用的本人手牌复核；对象不能重复。普通0–3与保留4–8均不冒充状态9，不改旧身份候选。
- 媒体授权、素材成稿、卡位、实际录音/播放和完整独立验收待办。

## 曹休经典独立历史试点
- 官方[2018第8赛季441](https://www.sanguosha.cn/pc/news-detail-441.html)于2018-08-02列换上曹休，[2018-09-28公告471](https://www.sanguosha.cn/pc/news-detail-471.html)列移除。后者标题第十、内文第九赛季，故只引用公告日期/移除事实，非当前资格，也不声称保存完整历史赛季。
- H3 C23交付 `bc3a2d1938bd60732e8d14a5e502a50cd9ffb1a5:docs/tasks/hero-bundles/deliveries/msgs-3170.json` blob `19328606c011419749915521562f63a0991660c4` SHA256 `3ab24b54bb5167f051ad9f4ba2eb4e38c89af0d7f0ef60771e6309f42be7725f`；经典27145千驹9838/倾袭38752。官方[经典186](https://www.sanguosha.cn/hero-detail-186.html)与[界560](https://www.sanguosha.cn/hero-detail-560.html)机制不同。
- 本地历史rank独立候选：伤后仅自身向外距离缩短并限最小1，查询不产生事件；实际失血提示仍依源约定。倾袭以真实已使用的物理杀、实际武器、目标及伤害票据绑定；私选等于武器范围手牌再同时弃该武器，或伤害+1。默认开关未变，独立身份候选未在本分支启用，音画及实机待办。

## 陈群经典独立历史试点
- 官方[2019第19赛季629](https://www.sanguosha.cn/pc/news-detail-629.html)于2019-06-28列换上陈群，[2019第22赛季681](https://www.sanguosha.cn/pc/news-detail-681.html)于2019-09-27列移除。仅证经典历史资格；不宣称当前2026 S12或重制完整2019赛季。官方[经典176](https://www.sanguosha.cn/hero-detail-176.html)区别于界406、势673。
- H3 C23交付 `ca47b102604f3be77ea2f1fbee9acf829cf44c53:docs/tasks/hero-bundles/deliveries/msgs-3338.json` blob `652cc4d098164effc908447d231cebee2309538b` SHA256 `11ad5bb71432c727bccd77b7c82543b3ebda8b3ca854a40d1b62bfcbef4de39a`；经典33890，定品10892、法恩10890。独立身份候选不代验排位。
- 独立历史试点：定品物理支付按同类用牌/弃牌记账，目标须受伤且未被本回合黑判限制；真实牌堆到处理区、鬼才改判及最终判定；黑判实际摸牌，红判绑定状态8。法恩以真实翻面/横置事件票据触发私选；反横置不触发。未声称鬼道局内触发，因为当前历史本地池不含鬼道。默认开关和原身份支线未改变，音画及实机待办。
- 本地NSH0.9.0类型检查及历史排位合同34/34；Lean4.19实际通过三终局168/114/115步、付款取消37/目标取消38/改判取消39/法恩取消24步前缀。13个类型完整反例和缺数组/错布尔两个解析反例拒绝。旧曹休三终局及前缀148/92/316/140、孙资刘放135与普通身份12步的旧帧均未携新字段且接受。旧15份历史存档回执逐字未改。
- 三局独立实际host回执（非托管CI、未入库私人轨迹）：
  - seed17 座0胜0，168步，35次私选恢复，SHA256 `036ce2570e54c1f98f6336da82cfdf00bc06482521be582a3e39419a970116bb`；鬼才4次实际改判。
  - seed22 座0负1，114步，10次私选恢复，SHA256 `a728f44df24aea2fc97e5bb09030682c668ec1be0eacbbbe940e762921c3c555`。
  - seed82 座2负0，115步，16次私选恢复，SHA256 `528ed09a795d1948cce8344a0ec9a66b7535dc1532cb62001faddef62b19fca4`；鬼才3次实际改判。
- 每局实际定品开判/红/黑及奖励转移、法恩横置/翻面均命中；同回合合法付款、高低血量约束、状态票据及启用仅限该版。法恩验证票据来源、状态修改、私下权利与至少一个真实摸牌转移，不声称完整自动裁判所有组合。本地专项之外的标准Windows全套CI、真实播放和独立验收仍待。

## 第二十九版 · SP孙尚香

[历史资格、版本差集、三局与分支验证](ranked-sp-sun.md)。仅本地 S12 试点。
