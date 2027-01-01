# OpenSha 规则内核的形式化验证

## 可扩展规则

参见[优先级、时机和扩展语言](../docs/rule-engine.md)。[protected_execution](OpenSha/Ruleset/Prefix.lean) 量化所有输入及满足保持性要求的宿主。[sandbox_safe](OpenSha/Ruleset/Arena.lean) 给出一个已证明满足要求的具体宿主。[complete_contract](OpenSha/Extension.lean) 是实际身份局回放器的联合定理。原生 check-pack、run-pack、audit-pack 分别检查规则包、运行资源模型、复核自定义牌桌的公开事件记录。

本目录用 Lean 4.19.0 和随附标准库编写。先读 [Run.lean](OpenSha/Run.lean) 和 [Safety.lean](OpenSha/Safety.lean)，再按问题查阅下表。

## 证明的命题

把局面记为 $s$，一次输入 $e$ 包含一条指令和效果层提议的下一个局面。在 [Kernel.lean](OpenSha/Kernel.lean) 中，`accepts` 检查指令、选将、扣次、牌移动、时序、体力和状态记录，最后检查下一局面本身。`commit` 只在全部检查通过时采用新局面。

$$
C(s,e)=\begin{cases}
 e.\mathrm{next}, & \mathrm{accepts}(s,e)\\
 s, & \text{otherwise}
\end{cases}
$$

令 $s_0$ 是通过 `opening` 检查的起始局面。对任意输入流 $e_0,e_1,\ldots$，递推 $s_{n+1}=C(s_n,e_n)$。[Kernel.stream_safety](OpenSha/Run.lean) 给出

$$
\forall n\in\mathbb N,\quad
 \mathrm{Safe}(s_n)\ \land\ s_n.\mathrm{revision}\le n\ \land\ \forall i<162,\ \mathrm{count}(i,s_n.\mathrm{cards})=1.
$$

此外，不符合 `Transition` 的输入保持原状态，已经结束的局面在任意后续步保持不变。输入流可以包含任意伪造的命令和错误候选状态。这里的“任意”指 Lean 数据类型中的所有值。外部 JSON 的解析和宿主的数值范围另行处理。

### 为什么能从一步推广到整局

1. [Frame.check_iff](OpenSha/State.lean) 对照排列、身份数量、胜负、体力、区域、响应窗口等命题，证明检查器返回真当且仅当局面满足 `Frame.Safe`。合法开局蕴含 `Safe`。[openings_exist](OpenSha/Match.lean) 为六种配置分别构造可通过检查的开局。
2. [accepts_iff、step_safe](OpenSha/Kernel.lean) 将提交分成通过和拒绝两种情形。通过得到新局面的 `Safe` 证明，拒绝沿用原局面的证明。
3. [committed_replays、safe_run](OpenSha/Run.lean) 对任意长的输入列表归纳，证明删去被拒绝的请求后，剩余指令仍是原输入的有序子序列，严格回放得到完全相同的结果。版本号恰好等于成功提交数。
4. [game_safety](OpenSha/Safety.lean) 对严格回放的任意切分 $xs+\!+ys$，给出可达的中间状态和它的 `Guarantees`。剩余步骤不能复活中间状态中已死亡的座位，选将结束后也不能换将。任何一步丢失的牌都不能靠后面补回一张来通过检查。
5. [progress](OpenSha/Progress.lean) 在每个合法、未结束的决策点构造一个通过命令检查的选择。它会选第一个候选、结束出牌、弃第一张手牌或放弃响应。运行时测试同时检查该选择确实存在于可操作菜单。

## 结束出牌之后还要操作几次

[关闭出牌阶段](OpenSha/Closing.lean)给出可执行的分支选择。游戏的阶段调度和提交检查都使用同一条生成指令 `closePlay`。[EndPlay.lean](OpenSha/EndPlay.lean) 对已接受的操作序列证明以下性质。

令 $d=\max(0,\text{手牌数}-\max(0,\text{手牌上限}))$。在玩家提交“结束出牌”后计算上界，结束出牌这一步本身不计入上界。普通流程的基础预算是 $d$。可询问跳过弃牌时，预算为 $d+1$。有跳过权限时，即使 $d=0$ 也保留一次选择。若先进入赠牌窗口，基础预算改用 $d$ 加上 `Gift.reserved` 给出的提问与付款上界。若仍可触发弃牌返还，`closingBudget` 将基础预算 $n$ 调整为 $2n+4$。

- `end_play_bound` 证明当前回合不再出现主动出牌窗口。继续接受达到上界次数的操作后，一定已进入该回合的结束阶段或更晚的回合。若牌局已经结束，无法再凑够这些操作，终局保持不变。
- `closing_decreases` 证明每次被接受的操作要么离开弃牌流程，要么使剩余量严格下降。`closing_countdown` 将单步下降推广到任意长的后续回放。
- `accepted_skip` 证明新版可用查询在没有赠牌窗口时必定发出相应程序的询问。`Closing.chosen_branch` 绑定程序、阶段、主体和真实选择，因此零溢出时也能区分两种选择。
- `slash_blocks_skip` 证明主动使用杀后本回合不能再出现「克己」选项。`reply_blocks_skip` 同样覆盖新版出牌阶段内本人应答打出的杀。转化后的牌按实际牌名判断。

例子是 5 点体力、8 张手牌。普通角色还应弃 3 张。若这时吕蒙符合「克己」条件，可以一步选择跳过，或者用一步放弃发动后再弃 3 张。以上结论以当前武将池、手牌上限规则及每次选一张弃牌的输入方式为准。等待玩家的时间和被拒绝的操作都不计入上界。

## 同一次提交里发生多次死亡

一条命令可能触发多次伤害。调度记录把每次宣告死亡都记成单独事件。[no_events_after_win](OpenSha/Death.lean) 证明每个仍有后续调度事件的前缀都未分出胜负。[decisive_death](OpenSha/Death.lean) 进一步证明，达成胜负的那次提交必须以死亡作为最后一个调度事件。该角色死亡前仍未决出胜负，死亡后的身份计数恰好对应最终结果。

每次死亡都有一条记录，含阵亡座位、获得击杀归属的座位或空值，以及奖惩在移牌列表中所占的区间。区间左闭右开，按死亡次序排列，互不重叠。记录缺失会被拒绝。

- 终局死亡的奖惩区间必须为空。从记录的清理起点到这次提交结束，只允许把处理区或阵亡者区域中的牌移入弃牌堆。
- 无有效击杀归属时，奖惩区间必须为空。未终局且有有效归属时，击杀反贼从可用的牌堆和弃牌堆中至多取三张，数量等于 3 与可用张数的较小值。
- 主公误杀忠臣时，必须弃尽手牌、装备及随宝物离开的存牌，禁止挪动判定区。移牌区间按起始局面和实际移牌记录重建，对照实体牌编号。

击杀归属、奖惩区间起点由效果层给出。内核检查座位、当时的存活情况以及记录与移牌的一致性。它尚未从每个技能的完整因果链反推真正的伤害来源和清理起点。

## 已验证的规则

| 问题 | Lean 定义与定理 | 游戏端 |
| --- | --- | --- |
| 牌组和身份 | [Deck](OpenSha/Deck.lean) 的 `pack_size`、`composition`、`basics` 验证 162 张牌及分类数量。[Physical](OpenSha/Physical.lean) 验证武器范围、槽位和延时牌面。[Roster](OpenSha/Roster.lean) 验证 25 人名单与基础体力 | [pack](../standard/pack.ts)、[identity](../standard/identity.ts) |
| 胜负与选将 | [Identity](OpenSha/Identity.lean) 的 `layout_iff`、`lord_iff`、`rebels_iff`、`spy_iff`、`winner_iff`。[Selection](OpenSha/Selection.lean) 的 `chosen`、`completed` 和 [Kernel.generals_fixed](OpenSha/Kernel.lean) | [identity](../engine/identity.ts)、[kernel](../engine/kernel.ts) |
| 胜负时点和击杀奖惩 | [Verdict](OpenSha/Verdict.lean) 检查一条指令内部的死亡次序及奖惩涉及的实际移牌。[Death](OpenSha/Death.lean) 的 `decisive_death`、`decisive_cleanup`、`reward_for_rebel`、`penalty_spares_delays` 证明终局时点、清理范围、奖励数量和处罚范围 | [identity](../engine/identity.ts)、[schedule](../engine/schedule.ts)、[kernel](../engine/kernel.ts) |
| 牌的唯一性 | [Cards](OpenSha/Cards.lean) 将实体牌检查等价到与编号 0 至 161 的排列关系。五谷丰登的展示行引用处理区，不重复计数 | [kernel](../engine/kernel.ts) |
| 牌的位置、发牌与回收 | [Inventory](OpenSha/Inventory.lean) 核对初始每座四张和材料支付去向。[Routing](OpenSha/Routing.lean) 检查合法来源、目的和不可重复支付。[Kernel.no_teleport](OpenSha/Kernel.lean) 要求跨区移动留下记录。[Piles](OpenSha/Piles.lean) 的 `every_draw`、`recycle_only_when_empty`、`no_draw_during_sweep` 约束牌堆顶和回收顺序 | [movement](../engine/movement.ts)、[zones](../engine/zones.ts) |
| 回合、阶段与插入 | [Schedule](OpenSha/Schedule.lean) 的 `normal_iff`、`insert_lifo`、`no_early_turn`、`forward` 约束轮转与阶段位置。[Kernel.no_phase_holes](OpenSha/Kernel.lean) 要求回合内经过的阶段位置连续。跳过的阶段也占一个位置。[Flow](OpenSha/Flow.lean) 单独证明栈和调度原语的顺序 | [game](../engine/game.ts)、[schedule](../engine/schedule.ts) |
| 结束出牌与弃牌 | [Closing](OpenSha/Closing.lean) 的 `route_formula` 核对手牌上限和「克己」分支。[EndPlay](OpenSha/EndPlay.lean) 的 `end_play_bound`、`closing_decreases` 和 `slash_blocks_skip`、`reply_blocks_skip` 证明上述上界和使用限制 | [game](../engine/game.ts)、[kernel](../engine/kernel.ts) |
| 选目标与响应 | [Targeting](OpenSha/Targeting.lean) 与 [Intent](OpenSha/Intent.lean) 核对实体材料、转化、牌种、目标数、距离、延时重复和响应种类。[Actions](OpenSha/Actions.lean) 从实际接受的输入推出 `no_proactive_reply`、`legal_slash`、`slash_in_range`、`can_only_save_self_with_wine` | [rules](../engine/rules.ts)、[intent](../engine/intent.ts) |
| 杀和酒 | [Usage](OpenSha/Usage.lean) 和 [Budget](OpenSha/Budget.lean) 验证每回合至多一次主动饮酒和一次加成消耗、无豁免时至多一次计次杀。[paid_slash](OpenSha/Actions.lean) 验证一张主动杀计次一次。酒的使用与生效允许被连营隔开 | [usage](../engine/usage.ts)、[use](../engine/use.ts) |
| 体力与状态 | [Health](OpenSha/Health.lean) 的 `run_preserves`、`death_stable` 验证体力事件序列。[Status](OpenSha/Status.lean) 区分铁索横置、属性传导解除、翻回正面和吸收伤害。死亡须清空私有区域及状态 | [health](../engine/health.ts)、[status](../engine/status.ts)、[damage](../engine/damage.ts) |
| 嵌套响应 | [Windows](OpenSha/Windows.lean) 检查响应顺序、无重复询问、反制牌在处理区和奇偶性。[Frame.responding_to_inner](OpenSha/State.lean) 要求当前响应与最内层窗口一致。[Flow](OpenSha/Flow.lean) 证明一次无新伤害插入的救援过程有递减量 | [windows](../engine/windows.ts)、[responses](../engine/responses.ts) |
| 规则生成 | [VM](OpenSha/VM.lean) 的 `compile_correct` 证明表达式编译保持求值结果。[Logic](OpenSha/Logic.lean) 的 `Test.correct`、`wire_correct` 覆盖条件和指令编码。[Export](OpenSha/Export.lean) 输出规则、阶段和牌表 | [generated](../engine/generated.ts)、[vm](../engine/vm.ts) |

### 无界面技能实验

[Laboratory](OpenSha/Laboratory.lean) 额外检查实验阵容的技能记录。[Injury](OpenSha/Injury.lean) 将实际伤害与各座位体力流水对账，区分已支付、等待处理和已结算的伤害。[Strategy](OpenSha/Strategy.lean)、[Rage](OpenSha/Rage.lean)、[Endurance](OpenSha/Endurance.lean) 和 [Seizure](OpenSha/Seizure.lean) 分别检查军略、暴怒、忍与额外回合、借技和装备栏恢复。各项假设和复现命令见[四名神将的技能实验](../docs/extra-skills.md)。

## 如何复验

从项目根目录执行

```powershell
node tools/verify.mjs
node tools/verify.mjs --save formal/examples/discard-choice.json
```

第一条命令编译 Lean 项目、审计定理依赖、对比重新生成的文件、对同一批整数输入比较两端结果，最后复核真实对局及故意篡改的反例。第二条命令检查一个真实的未完成存档。它从种子和操作重建私有状态，再交给原生 Lean 工具。可将示例替换为 当前五人局的本地 JSON。

只复验 Lean 的证明时，在已配置对应版本 Lean 的环境中执行

```powershell
cd formal
lake build
lake env lean Audit.lean
```

[Audit.lean](Audit.lean) 遍历 `OpenSha` 命名空间内的所有定理声明，检查其传递公理依赖。白名单只有标准的 `propext`、`Classical.choice` 和 `Quot.sound`。任何依赖 `sorryAx`、额外公理或不受信求值的定理都会导致审计失败。审计总数包含 Lean 自动生成的辅助声明。

### 两种输入格式

- 本地 v4 存档包括版本、无符号 32 位种子、五人场景编号、规则标识和紧凑命令。使用 `node tools/verify.mjs --save FILE` 从产品入口重建。只接受当前准入目录，不读取自定义规则包或历史格式。
- 原生工具读取扩展回放，仅接受 `evidenceVersion = 3` 的当前证据，每行一个含 `initial` 和 `moves` 的 JSON 对象。每条记录含 `action` 与候选局面 `next`。完整字段由 [Frame](OpenSha/State.lean) 和 [Command](OpenSha/Intent.lean) 定义。回放会暴露整副牌的顺序、隐藏身份和手牌，只供本地调试。

在 `formal` 目录下，Windows 可直接执行

```powershell
.\.lake\build\bin\rules.exe prefix ..\.nsh\verify\save.trace.ndjson
.\.lake\build\bin\rules.exe verify ..\.nsh\verify\matches.trace.ndjson
```

`prefix` 允许未结束的局面，`verify` 额外要求最终胜负已决。身份局基础转移失败时会报告版本号，扩展轨迹不匹配时会单独报告。

## 结论的边界

- 覆盖的是所列身份局模型和合法决策边界。完整的 TS 效果栈、技能触发条件、插入事件来源、跳过阶段的具体理由和击杀归属仍包含手写逻辑。校验器能检查记录与状态是否一致，并未证明所有可能的效果记录都由唯一正确的卡牌原因产生。
- 同一张牌在多个目标上的所有技能组合、历史版本差异和每个官方问答没有逐条形式化。牌堆证明检查洗牌前提、新牌堆排列和之后的抽取顺序，不证明随机数分布公平。
- `progress` 证明存在可提交的指令。它不证明任意策略必然获胜或结束，也不保证任意扩展技能一定会产生可接受的新局面。应用对异常循环有单次结算保护。
- Lean 形式化了指令语义和核心检查。宿主 TypeScript 解释器、投影、数值范围、JSON 传输、编译器和平台实现仍是边界。跨语言差分、独立回放和界面测试是补充证据。普通游戏进程直接运行生成规则和本地校验，独立 Lean 复验由开发工具完成。
- `tests/table.ts` 和 `tests/fixtures.ts` 使用的小牌堆、无身份队伍局用于隔离测试。它们不满足 162 张身份局的开局前提，不能引用本目录的整局定理。
