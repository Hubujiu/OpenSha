# OpenSha · 江山弈交接记录

2026-12-27 · [竞技分支已合入](https://github.com/Hubujiu/OpenSha/pull/6) · 接续 [#4 交接基线](https://github.com/Hubujiu/OpenSha/blob/01ae6de636fe96a7bd26266fdabdec24c816a038/HANDOFF.md) · [并行分工与独立验收](docs/workstreams.md)

**接手时先跑 `node tools/ci.mjs code proof art`。** [四名神将的十二个初始技能](docs/extra-skills.md)已接入无界面实验。固定版本的 `extra` 包已有 29/29 个初始技能 ID 通过定向测试。当前可以本地开局、存档、回放和运行技能实验。仍需逐项对照外部模式与技能、补齐逐将逐版的立绘、技能与阵亡等语音，以及基本牌和锦囊的配音。没有新增角色卡，也没有实现联网匹配。

## 运行与定位

环境采用 Node 24.22.3、NSH 0.9.0、Lean 4.19.0 和 pnpm 10.32.1，安装方法见[本地验证及 PR 流程](docs/ci.md)。仅试玩需要 NSH，无需 Lean、外部仓库或音频生成服务。命令在仓库根目录执行。

```powershell
nsh run App.tsx
```

快速验收时，先在「对决」选「单挑」，出牌后退出再读档，检查行动座位、手牌与轮次。再开「奇局」里的「战棋」，确认移动改变可选目标，静音、恢复和离开牌桌时没有旧语音补播。

| 分组 | 当前可选玩法 |
| --- | --- |
| 身份 | 4 人、5 人、6 人、7 人、8 人、8 人双内 |
| 对决 | 单挑、车轮战、双将决、烽火、双人排位、双人替补 |
| 军阵 | 三人接力、三军、四人夺帅、官渡、剑阁、四方竞渡 |
| 合战 | 一敌二、合纵、兵临城下、讨伐、暗将合战、明忠 |
| 奇局 | 谋攻、两军暗战、战棋、群雄逐鹿、擂台、智斗 |
| 演阵 | 叫阵、明将、自由配将、应变、战棋夺帅、战棋接力 |

30 种竞技玩法采用本地规则，具体差异以[配置与玩法说明](standard/contest.ts)和[规则实现](engine/contest/)为准。六种身份配置与三十种竞技玩法的首轮核对按[身份](docs/modes/identity.md)、[对决与军阵](docs/modes/teams.md)、[阵营与战棋](docs/modes/factions.md)、[合战与叫阵](docs/modes/coalition.md)归档。清单记录本地规则和已识别差异，仍需继续核对参考项目的可选配置。

**旧档提醒**　明忠的隐藏主公击杀暗忠时不再公开专属惩罚。旧版 v3 明忠档可在验签并重放未受影响的前缀后继续，若已执行过该惩罚会提示无法原样恢复。剑阁修正了旧阵型中两处护甲在同一阵营、行动次序未交替的问题。旧版剑阁规则签名与新阵型不同，请保留原文件并用原版复盘。遇到无法读取的存档或无法确认存储状态时，开始选将会先要求[确认覆盖](docs/modes/identity.md#本机旧档保护)。取消、退出选将和练习不会改动原档，新局首次成功写入才会替换它。

| 修改目标 | 入口和约束 |
| --- | --- |
| 开局、阵营、候补、棋盘与胜负 | [界面入口](ui/session.ts) → [竞技计划](formal/OpenSha/Contest.lean) → [竞技结算](engine/contest/) → [回放检查](formal/OpenSha/ContestReplay.lean)。展示文案不参与执行。 |
| 技能与选择 | [规则包和事件调度](engine/ruleset/)、[特性](engine/traits.ts)、[技能实现](engine/abilities/)、[实验记录检查](formal/OpenSha/Laboratory.lean)。只向 UI 和机器人提供[当前座位视图](engine/view.ts)，注意暗将、手牌和星牌的可见性。 |
| 存档与恢复 | [对局日志](engine/match.ts)使用 v3 紧凑编码，每 32 步一页。恢复时重新验算，限制为 50,000 步和 12,000,000 个字符。v1 仅支持无自定义规则包的非竞技局，v2 限非竞技局且需规则匹配。 |
| 音画 | [牌面反馈](ui/feedback.ts)、[解码缓存](ui/audio-bank.ts)、[播放管理](ui/media.ts)、[资源索引](art/score.ts)。特效与语音缓存上限分别为 10 和 4，背景音乐使用单路播放。 |

## 验证结果与边界

本地 `code`、`proof`、`art` 全部通过。无界面测试 **590/590**。提交后以该 PR 最新 SHA 上的 **OpenSha CI** 为准。GitHub 按变更范围选检查，额外的长时间模拟、外部静态审计与各平台解码不属于默认 CI。

- Lean 审计了 2,314 条定理声明，含生成的引理。宿主与 Lean 的 17,664 份虚拟机输出一致。参阅[证明假设与适用范围](formal/README.md)、[状态安全性](formal/OpenSha/Safety.lean)和[有限步执行](formal/OpenSha/Run.lean)。
- 从满足开局条件的状态出发，已证明的安全性质覆盖模型规定的有限步执行。整局必然结束、所有外部技能的语义等价、TypeScript 与 Lean 在任意输入上的一致性、设备音画和存储都超出这一结论。**不能据此承诺整个游戏零缺陷。**

| 回放或检查 | 通过的正例 | 被拒绝的篡改样本 |
| --- | --- | --- |
| 竞技 | 30 份，8,609 步 | 38 |
| 技能实验 | 48 份，8,947 步 | 194 |
| 目标选择 | 4,259 份，116,978 步 | 5 |
| 身份回放 | 5,356 次决策、10,436 次实体移牌 | 79 |
| 牌面变换 | 21 份，390 步，含 76 次转换 | 12 |

[无界面实验阵容](standard/lab.ts)有 93 名角色，界面仍为原有 25 名。每种策略遍历 4,278 个无序角色对，按种子补足 3 至 8 人桌。每步检查局面，抽样复核存档恢复。全部 **12,834 局、3,017,353 步**在每局 3,500 步预算内结束。同桌只说明两个角色参与了同一局，不能保证其技能都触发过。

| 策略 | 步数 | 最长一局 | 复现种子 |
| --- | ---: | ---: | ---: |
| bot | 1,084,671 | 1,581 | 4181 |
| mixed | 1,025,171 | 1,206 | 3295 |
| random | 907,511 | 1,094 | 1747 |

在六种身份配置和三十项竞技玩法上，用 `bot`、`mixed` 和 `random` 各跑种子 0 至 49，共 5,400 局、1,410,427 步，均未达到 5,000 步上限，抽查恢复 324 次。复现命令为 `node tools/simulate.mjs 50 mixed full 5000 0 --json`，依次替换策略名。

另以四名新增武将的 24 种座次各跑三种策略，72 局共 16,159 步均通过存档恢复和 Lean 回放。单独从 [#4](https://github.com/Hubujiu/OpenSha/pull/4) 的旧实验配置抽取 89 局，共 16,101 步。用新引擎恢复后，逐局比较存档字节及零号位的玩家视图，均保持一致。

### 技能覆盖怎样读

参考固定在 libnoname/noname 的 [8bacf20 模式目录](https://github.com/libnoname/noname/tree/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode)和[角色目录](https://github.com/libnoname/noname/tree/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/character)。对照资料还包括[官方模式介绍](https://www.sanguosha.com/mode)、[规则集](https://gltjk.com/sanguosha/rules/)以及 Wiki 的[七星](https://wiki.biligame.com/sgs/七星)、[武魂](https://wiki.biligame.com/sgs/武魂)、[魄袭](https://wiki.biligame.com/sgs/魄袭)、[龙怒](https://wiki.biligame.com/sgs/龙怒)和[结营](https://wiki.biligame.com/sgs/结营)。同名技能可能跨版本变化，核对时记录具体 ID 和版本。

- 27 组共 2,889 条角色记录、5,824 个角色与技能的绑定，去重后 5,340 个初始技能 ID。有 **181 个**映射到本地技能并通过带精确 ID 的定向测试，**5,159 个**待映射。分包统计为 `standard` 52/52、`shenhua` 97/97、`extra` 29/29。另有 `jixi`、`qingce`、`drlt_huairou`、`chanyuan`、`jilue` 五个仅在局中获得的技能通过定向测试。
- 全量结构检查做了 57,780 次绑定测试和 69,010 次合成事件测试。5,323 个 ID 可提取至少一种接口，17 个未提取到。仍有 66 处动态字段和 4 个缺失引用待人工复核。合成事件验证注册、归属和调度，无法验证外部技能的实际代价、效果、时序或 AI。
- 静态审计只读取外部文件，不执行第三方逻辑。输入快照、生成报告及私有音频母带均不入库。默认检查无需这些材料。

### 资源与性能

[音频检查](tools/ci/audio.mjs)核对了 51 条单声道短音频和 2 首立体声配乐，共 2,686,528 字节。开局前为[《江雾》](art/music/river.mp3)约 68 秒，对局中为[《渡阵》](art/music/march.mp3)约 84 秒。两首配乐都将开头 8 秒叠入尾段，行军脚步和甲兵碰撞声随乐势进入。启动键和模式切换使用机械按键声。45 种牌面反馈使用 26 条非语音效果和 24 条普通话装备语音。丈八蛇矛保留短句「在手」。只创建了一个获授权的原创声线。Sound 拦截了「杀一下」等基本牌与锦囊配音的生成，当前这些牌保留非语音反馈。详见[素材范围](ASSETS.md)。

以下保留交接版本 `8b44f9e` 与 `bd7d310` 的原始基准。两版在同一台 Windows 主机使用 Node 24.22.3，运行 `node --expose-gc tools/bench.mjs 5 5`。每轮依次跑八人身份局种子 0 至 4，共五轮，表中为各指标的中位数。包含视图、机器人决策、提交和每步编码。两版实际对局长度略有变化。

| 指标 | 基线 bd7d310 | 交接版 8b44f9e |
| --- | ---: | ---: |
| 每轮总步数 | 1,261 | 1,241 |
| 每轮耗时（ms） | 809.45 | 163.29 |
| 每轮 CPU 时间（ms） | 374 | 62 |
| 每步平均编码字节 | 39,616.38 | 16,148.75 |
| 每局最终存档平均字节 | 45,100 | 18,268.4 |
| 轮末堆使用量（MiB） | 39.24 | 24.62 |
| 轮末进程常驻内存（MiB） | 129.37 | 99.41 |

这是无界面基准，内存为采样值。渲染帧时间、音频解码峰值、实际磁盘写入量和安装包大小需在目标设备另测。

## 复跑与排错

```powershell
pnpm --dir tools/art install --frozen-lockfile --ignore-scripts
node tools/ci.mjs code proof art
node tools/verify.mjs --save formal/examples/last-wine.json
node tools/simulate.mjs 50 mixed full 5000 0
node tools/strain-extra.mjs
node tools/strain.mjs bot
node tools/strain.mjs mixed
node tools/strain.mjs random
node --expose-gc tools/bench.mjs 5 5
```

[模拟器](tools/simulate.mjs)的 `full` 覆盖 36 种配置，`arena` 仅覆盖 30 种竞技玩法，`all` 仅覆盖 6 种身份配置。排查时先看是否达到步数上限。[组合测试](tools/strain.mjs)接受左闭右开的种子区间，例如 `node tools/strain.mjs bot 4181 4182` 复跑本轮最长一局。先保存失败种子和最后几步，再补最小回归样例。阵容顺序变化会影响种子对应的角色。

平台回归需本机具备对应的 NSH 目标环境。

```powershell
node tools/ci/decode.mjs web
node tools/ci/decode.mjs windows
nsh test Arena.test.tsx --target web
nsh test Arena.test.tsx --target windows --release
```

若需重做外部审计，先跑 `code` 与 `proof` 产出测试报告和 Lean 检查器。将固定版本的只读参考目录作为参数传入，目录下应有 `apps/core`。以下示例假设目录位于仓库外。

```powershell
$ref = "..\noname"
git -C $ref rev-parse HEAD
# 应为 8bacf20aa4be118c50b573678a53b12bf7e34280
node tools/skill-audit.mjs $ref
New-Item -ItemType Directory -Force .nsh/audit-tools | Out-Null
pnpm --dir .nsh/audit-tools add acorn@8.15.0 --ignore-scripts
node tools/skill-interfaces.mjs $ref
node tools/verify-bindings.mjs $ref
node tools/probe-hooks.mjs $ref
```

查看 `.nsh/ci/skill-audit/` 下的 `counts.json`、`bindings.tsv`、`interfaces.json` 和 `ownership.tsv`。日常 CI 报告在 `.nsh/ci/reports/`。

## 后续优先级

1. **从已复现的差异选下一个规则改动。** 例如谋攻的脱身和两军暗战的奖惩。先标清适用版本与预期结果。改变已保存对局的行为时核对旧档，避免静默改写。
2. **逐一验证新映射。** 更新[角色实验](standard/lab.ts)及[技能绑定](standard/probes.ts)，在 [tests](tests/) 用 `[精确ID] 技能名` 标题覆盖生效、无效、取消、重放与隐私。要扩展夺锐的可借用清单，先明确新技能的私有记录、订阅与清理时机。
3. **保持 Lean 源码与导出同步。** 执行 `node tools/verify.mjs --generate`，核对 [engine/generated.ts](engine/generated.ts) 差异，再跑完整检查和组合测试。
4. **做好授权和实机复核。** [六项独立协作任务](docs/workstreams.md)中，立绘和武将语音两组按 [BWIKI 武将图鉴](https://wiki.biligame.com/msgs/武将图鉴) 的武将与版本分批交付，每个技能及衍生技分别核对触发条件、台本、字幕与录音。回放摘要、立绘留白检查、牌面配音清单和设备报告四项工具均已合入。图鉴立绘按指定版本原画与孙尚香定稿双图评审，缺图先待核。原创或获授权作品经复核后方可接入。保持现有独立静音开关和非语音回退。
