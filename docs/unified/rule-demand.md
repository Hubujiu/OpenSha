# 全库规则需求与优先次序

从 [分句证据](../../content/skill-materials/evidence.json) 和 [实现核对表](../../content/skill-materials/capability-links.json) 离线生成。每一项是待核实的规则需求，不能直接作为可执行指令或准入凭证。

## 范围

覆盖 697 位纳入的武将，共 2,648 个技能版本。其中现行 2,005 个，历史 643 个。180 个衍生版本已计入总数。资料页的 26 个版本及无武将主页的 8 个版本也在总数内，未据此增列武将。保留 2,079 个不同的规则指纹。

已验证 2,647 份标签及分句位置。未解析 1 份，另有 41 份带复核标志，3 份未选出触发标签。保留 5,655 个有证据的位置，包含 15,036 次原子需求引用。类型栏的序号为 0，正文从 1 开始。

缺少已安装见证的版本共 **352** 个。其中 320 个涉及无见证标签，41 个涉及仅能编译的标签，重叠 9 个。42 个版本同时涉及多个有缺口的类别。已有见证只证明某条已安装规则能执行局部操作，不能推出同类技能已完整实现。

## 按版本去重的规则需求

每个标签只属于一个类别。同一个技能版本在每一类最多计一次，可跨多类出现。末列只计算当前缺口集中于本类的版本。

| 规则 | 标签 | 版本 | 武将 | 历史 | 待复核标志 | 有缺口 | 仅本类 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 选择与同时提交 | 5 | 2,083 | 673 | 509 | 29 | 4 | 1 |
| 实体牌的移动与分配 | 8 | 1,434 | 582 | 363 | 22 | 4 | 4 |
| 伤害、体力与护甲 | 11 | 1,168 | 491 | 283 | 30 | 34 | 28 |
| 次数、限制与手牌上限 | 7 | 1,163 | 511 | 281 | 21 | 1 | 0 |
| 用牌、应答与转化 | 6 | 1,142 | 497 | 280 | 18 | 0 | 0 |
| 摸牌、补足与替代摸牌 | 3 | 991 | 470 | 233 | 16 | 0 | 0 |
| 距离、范围与目标过滤 | 8 | 380 | 211 | 86 | 7 | 9 | 8 |
| 有界资源与计数 | 6 | 357 | 152 | 118 | 7 | 40 | 33 |
| 事件替代、取消与重复结算 | 3 | 278 | 171 | 79 | 10 | 6 | 3 |
| 牌堆、查找与排序 | 5 | 277 | 149 | 73 | 8 | 46 | 40 |
| 可见性与展示 | 2 | 277 | 157 | 66 | 3 | 0 | 0 |
| 技能的授予、借用与失效 | 9 | 276 | 146 | 70 | 8 | 39 | 31 |
| 历史与任务进度 | 4 | 250 | 135 | 61 | 7 | 3 | 3 |
| 阶段与回合 | 4 | 207 | 127 | 41 | 3 | 42 | 33 |
| 判定与拼点 | 3 | 192 | 101 | 35 | 3 | 0 | 0 |
| 区域、装备与附属牌 | 9 | 130 | 78 | 40 | 8 | 47 | 31 |
| 身份、座次与阵营 | 12 | 130 | 76 | 31 | 1 | 108 | 87 |
| 弃牌堆与结算材料 | 6 | 128 | 85 | 34 | 8 | 5 | 1 |
| 姿态与复原 | 3 | 108 | 60 | 20 | 0 | 0 | 0 |
| 数值表达式 | 2 | 7 | 5 | 1 | 0 | 7 | 6 |
| 候选武将与访客 | 3 | 2 | 0 | 0 | 0 | 2 | 1 |

## 实现顺序的估计

每轮假设补齐整个类别，优先选出能使最多版本不再缺少局部见证的类别。相同数量时优先影响范围更大的类别，再按固定标识排序。表中余量是假设值，实际验收仍以源码、回放和证明为准。

| 顺序 | 规则 | 涉及版本 | 本轮可消除最后一类缺口 | 假设剩余 |
| ---: | --- | ---: | ---: | ---: |
| 1 | 身份、座次与阵营 | 108 | 87 | 265 |
| 2 | 牌堆、查找与排序 | 46 | 42 | 223 |
| 3 | 区域、装备与附属牌 | 47 | 39 | 184 |
| 4 | 阶段与回合 | 42 | 37 | 147 |
| 5 | 有界资源与计数 | 40 | 39 | 108 |
| 6 | 技能的授予、借用与失效 | 39 | 37 | 71 |
| 7 | 伤害、体力与护甲 | 34 | 31 | 40 |
| 8 | 距离、范围与目标过滤 | 9 | 9 | 31 |
| 9 | 数值表达式 | 7 | 6 | 25 |
| 10 | 事件替代、取消与重复结算 | 6 | 6 | 19 |
| 11 | 弃牌堆与结算材料 | 5 | 5 | 14 |
| 12 | 选择与同时提交 | 4 | 4 | 10 |
| 13 | 实体牌的移动与分配 | 4 | 4 | 6 |
| 14 | 历史与任务进度 | 3 | 3 | 3 |
| 15 | 候选武将与访客 | 2 | 2 | 1 |
| 16 | 次数、限制与手牌上限 | 1 | 1 | 0 |

## 每类规则的参数与验收

标签旁为选中该标签的版本数。已安装局部见证、仅编译和无见证分列。常见上下文只取与该类标签同一分句的其他维度，按版本去重。共现不代表因果或先后次序。

### 用牌、应答与转化 `use`

参数包括使用者、付款者、请求对象、应答类型、生效牌名、实体材料、使用次数。分别验证直接使用、仅打出、代打出和无实体应答。按使用者记账，选择和扣牌按付款者验证。

- 局部见证涉及 `card.use`（992）、`card.respond`（291）、`card.viewAs`（328）、`card.relabel`（22）、`response.delegate`（40）、`response.forbid`（53）。
- 常见上下文包括 `target.self`（1094）、`trigger.use`（1092）、`target.card`（927）、`choice.select`（891）。

### 实体牌的移动与分配 `move`

参数包括发起者、出发区域、接收者、候选集合、下上界、顺序、是否弃置。每张牌只能从持有区域移出一次。分配完一张后重算余集，检查每人限额和合法放弃。

- 局部见证涉及 `card.move`（880）、`card.discard`（745）、`card.discardHand`（12）、`card.discardSuit`（3）、`card.discardMinimum`（7）、`card.distribute`（19）。
- 无见证涉及 `card.takeEach`（2）、`card.keepAndDiscard`（2）。
- 常见上下文包括 `target.self`（1323）、`target.card`（1284）、`choice.select`（1198）、`condition.optional`（1064）。

### 摸牌、补足与替代摸牌 `draw`

参数包括受益者、基准值、差值、单批上限、总量上限、替代数量。区分总量上限与本批上限。替代摸牌按实际替代张数结清余量，牌堆不足时核对真实所得。

- 局部见证涉及 `card.draw`（937）、`card.drawTo`（39）、`card.drawEqual`（33）。
- 常见上下文包括 `target.self`（876）、`target.card`（827）、`choice.select`（776）、`timing.after`（638）。

### 牌堆、查找与排序 `deck`

参数包括搜索区域、谓词、上下方向、分类条件、停止条件、随机源、剩余牌去向。检查重排前后牌的多重集、未选顺序、重洗次数和随机状态。不得借搜索暴露暗牌。

- 局部见证涉及 `card.deckOrder`（139）、`card.search`（132）。
- 无见证涉及 `card.shuffle`（3）、`card.classify`（30）、`card.gainNamed`（16）。
- 常见上下文包括 `target.card`（265）、`target.self`（262）、`choice.select`（236）、`state.deck`（236）。

### 弃牌堆与结算材料 `discard`

参数包括移动原因、事件编号、材料归属、结算区域、有效期、领取顺序。区分支付、弃置与结算。已离开原区域的材料不可重领，重洗后回到同一区域也不能复用旧凭证。

- 局部见证涉及 `card.enterDiscard`（87）、`card.searchDiscard`（34）、`card.claimDiscard`（22）、`card.gainDamage`（2）。
- 无见证涉及 `card.distributeDiscard`（2）、`card.attachDiscard`（3）。
- 常见上下文包括 `target.card`（126）、`state.discard`（124）、`target.self`（116）、`trigger.cardsMoved`（92）。

### 可见性与展示 `reveal`

参数包括所有者、观察者、可见字段、公开时点、隐藏时点。分别比较本人、知情者与其他席位的投影。恢复后只能看到当前许可的字段。

- 局部见证涉及 `card.reveal`（189）、`card.inspect`（94）。
- 常见上下文包括 `target.self`（267）、`target.card`（264）、`choice.select`（233）、`condition.optional`（220）。

### 伤害、体力与护甲 `vitals`

参数包括来源、对象、原因、属性、数量、增减顺序、传播方式、濒死检查。区分受伤、体力流失、回复和改写上限。逐点记录实际变化与护甲吸收，传播不得再次访问同一目标。

- 局部见证涉及 `health.damage`（781）、`health.lose`（216）、`health.recover`（263）、`health.max`（185）、`armor.gain`（24）、`query.healthDelta`（1）。
- 无见证涉及 `health.set`（23）、`armor.lose`（4）、`query.healthFloor`（3）、`query.wounded`（1）、`damage.adjustChain`（3）。
- 常见上下文包括 `state.health`（1151）、`target.self`（1042）、`timing.after`（774）、`choice.select`（744）。

### 有界资源与计数 `resource`

参数包括账户、所有者、资源类型、初始量、容量、变动量、支付条件、溢出处理。支付前检查余额，失败保持原值。分别记录请求量、实际变动和溢出，限额变化不能悄悄抹去余额。

- 局部见证涉及 `mark.write`（322）。
- 无见证涉及 `resource.gain`（24）、`resource.spend`（23）、`resource.limit`（5）、`resource.overflow`（1）、`resource.query`（19）。
- 常见上下文包括 `target.self`（346）、`choice.select`（275）、`target.card`（269）、`timing.after`（264）。

### 技能的授予、借用与失效 `ability`

参数包括来源程序、授予条件、技能身份、有效期、叠加策略、撤销条件。同名异版和多个来源分别记账。撤销仅影响对应来源，重复执行需证明触发次数有界。

- 局部见证涉及 `skill.acquire`（181）、`skill.disable`（85）、`skill.modify`（19）、`skill.repeat`（4）。
- 无见证涉及 `skill.virtual`（32）、`skill.amplify`（1）、`skill.invokeBorrowed`（1）、`skill.acquireByFaction`（3）、`skill.acquireMissing`（5）。
- 常见上下文包括 `target.self`（257）、`state.loadout`（256）、`target.skill`（243）、`timing.after`（160）。

### 次数、限制与手牌上限 `quota`

参数包括持有者、计数键、范围、额度、扣账时点、例外、重置边界。只在规定的提交点扣账一次。取消、重复应答、额外回合与跨阶段不应错误消耗或继承额度。

- 局部见证涉及 `usage.spent`（19）、`usage.limit`（907）、`usage.increase`（27）、`usage.firstCard`（2）、`query.handLimit`（139）、`rule.modify`（353）。
- 无见证涉及 `rule.increaseHandLimit`（1）。
- 常见上下文包括 `target.self`（1017）、`target.card`（860）、`choice.select`（793）、`condition.optional`（782）。

### 阶段与回合 `schedule`

参数包括阶段、锚点、进入条件、跳过条件、恢复点、排队顺序。跳过与结束分别核对。嵌套阶段、被中断的选择和额外回合按原锚点恢复。

- 局部见证涉及 `phase.control`（185）、`phase.skipOverlap`（1）。
- 仅编译涉及 `turn.extra`（41）。
- 无见证涉及 `turn.interrupt`（1）。
- 常见上下文包括 `target.self`（193）、`timing.phase`（189）、`target.card`（168）、`timing.after`（163）。

### 事件替代、取消与重复结算 `replace`

参数包括事件标识、时机、目标、替代动作、剩余次数、防重入条件。取消后不再执行原结算。重复结算保留材料归属且不得重复支付，检查中断后的剩余次数。

- 局部见证涉及 `event.cancel`（146）、`event.replace`（138）。
- 无见证涉及 `card.repeatResolution`（6）。
- 常见上下文包括 `target.self`（259）、`timing.replace`（218）、`target.card`（193）、`choice.select`（164）。

### 选择与同时提交 `choice`

参数包括发起席位、决策者、选项集合、数量、可否放弃、公开条件。先冻结合法候选和权限，同时提交时全部确认后再揭示。拒绝越权、过期与重复应答。

- 局部见证涉及 `choice.request`（2082）、`choice.simultaneous`（25）、`choice.optionSubset`（1）。
- 无见证涉及 `choice.predict`（3）、`choice.requireWhen`（1）。
- 常见上下文包括 `target.self`（1985）、`condition.optional`（1898）、`choice.accept`（1894）、`choice.select`（1803）。

### 判定与拼点 `revealCheck`

参数包括参与者、出牌区域、亮牌时点、修正来源、替换次序、比较规则、结清区域。双方独立验证点数修正与上限。改判后只使用最终有效牌，旧牌须有唯一去向。

- 局部见证涉及 `judgement.resolve`（113）、`judgement.replace`（5）、`contest.pindian`（79）。
- 常见上下文包括 `target.self`（180）、`choice.accept`（164）、`condition.optional`（164）、`target.card`（149）。

### 距离、范围与目标过滤 `range`

参数包括起点、终点、牌类、费用后状态、距离修正、目标历史、例外范围。分别验证有向距离、支付后的装备状态、目标合法性和数量。无距离限制不能绕过其他选人条件。

- 局部见证涉及 `relation.distance`（373）、`relation.addDistance`（57）、`rule.ignoreArmor`（10）、`rule.unlimitedDistance`（88）、`query.forceRange`（7）、`target.excludePrevious`（1）。
- 无见证涉及 `rule.unlimitedTarget`（5）、`query.rangeCount`（4）。
- 常见上下文包括 `state.relation`（372）、`condition.range`（360）、`target.self`（355）、`choice.select`（244）。

### 区域、装备与附属牌 `area`

参数包括区域所有者、区域类型、容量、实体编号、附属关系、禁用原因、离场动作。检查真实牌、虚拟装备和附属牌各自的寿命。区域失效、角色离场和恢复后保持唯一归属。

- 局部见证涉及 `card.attachNamed`（67）、`card.blockHand`（3）、`equipment.slot`（23）。
- 无见证涉及 `card.distributeAttached`（3）、`card.remove`（8）、`card.introduce`（23）、`zone.disableJudgement`（3）、`zone.disableEquipment`（4）、`equipment.virtual`（8）。
- 常见上下文包括 `target.self`（125）、`target.card`（119）、`choice.select`（86）、`timing.after`（79）。

### 历史与任务进度 `history`

参数包括观察事件、事件编号、归属者、时间范围、聚合方式、达成条件、失败条件。根据原始事件重建状态。多目标和重复回放不重复计数，任务终止后锁定最终结果。

- 局部见证涉及 `mission.state`（85）、`history.query`（176）、`history.recordFace`（15）。
- 无见证涉及 `history.phaseInjury`（3）。
- 常见上下文包括 `target.self`（201）、`state.history`（180）、`condition.history`（173）、`choice.select`（172）。

### 姿态与复原 `status`

参数包括对象、初始状态、目标状态、变化原因、触发时机。切换与设置分别验证。状态未变时不得发出变化事件。

- 局部见证涉及 `status.chain`（51）、`status.turnOver`（50）、`status.restore`（11）。
- 常见上下文包括 `state.stance`（93）、`target.self`（88）、`condition.status`（81）、`target.card`（72）。

### 身份、座次与阵营 `identity`

参数包括模式、席位、阵营、可见身份、存活集合、顺序、变更范围。区分角色身份、阵营和已公开信息，按当前模式和存活席位计算数量及相邻关系。

- 局部见证涉及 `query.population`（23）。
- 无见证涉及 `relation.seat`（10）、`relation.ally`（12）、`character.transform`（2）、`character.removeDeputy`（4）、`character.conceal`（1）、`rule.blockReveal`（3）、`faction.change`（11）、`query.formation`（6）、`query.factionCount`（22）、`query.factionSize`（4）、`query.matchFaction`（39）。
- 常见上下文包括 `target.self`（120）、`state.identity`（90）、`target.card`（85）、`choice.select`（74）。

### 候选武将与访客 `reserve`

参数包括候选池、已占用集合、抽取数量、展示对象、关联技能、归还区域。候选身份不能同时存在于两处。移除时只撤销该身份提供的技能，隐藏池不泄露给其他角色。

- 无见证涉及 `character.drawReserve`（1）、`character.replenishReserve`（1）、`character.removeVisitor`（1）。
- 常见上下文包括 `state.visitors`（2）、`target.card`（2）、`target.self`（2）、`timing.during`（2）。

### 数值表达式 `quantity`

参数包括取值对象、取值时点、聚合方式、取整方式、限幅。覆盖奇偶、零、空集合与边界。保持计算顺序，禁止隐式负数回绕。

- 无见证涉及 `query.handSum`（1）、`query.halfDown`（7）。
- 常见上下文包括 `target.self`（7）、`choice.accept`（6）、`condition.optional`（6）、`timing.phase`（6）。

## 核验与追溯

运行 `node tools/skill-materials/demand.mjs --check` 复核本表。用 `--details` 输出全部版本的来源、八维分句、依赖及见证边界。用 `--family use` 只查看一个类别的相关版本。保留每个版本的完整上下文，禁止把跨句标签自动拼成规则。

全部版本、证据位置和需求映射的 SHA-256 为 `36d8fe5ad8cbc6a9097047f50d9cbcdc722722f018db193b816bae621ebc2d13`。
