# 逐版本执行证据与能力缺口

按 [武将 ID](generals.jsonl) 查 [版本 ID](versions.jsonl)。纳入 697 名武将，另保留参考条目与未关联版本。每行固定修订和规则指纹。

已安装 136，仅离线编译 23，没有版本程序 2488，来源未知 1。已安装只表示存在入口，语义范围见 binding.assessment 和 boundary。

未安装版本中有 126 个与已安装版本正文指纹一致。parallels 只提供对照，武将、模式、授予条件与执行入口仍按各自版本核实。

运行 `node tools/capability-map/index.mjs --route 1168@20127` 展开分句、版本路径、对照规则、候选和处理函数。也可传入完整版本 ID、武将 ID、武将名或技能名。

1. needs.positions 为分句位置。用 tag 查 [需求示例](examples.jsonl)，仅 selected 是该示例所选原子。overlap 只表示本版本规则也用到该原子。unannotated 为无原子标注的分句。词面命中不产生绑定。
2. rules 按技能键与规则编号定位。dispatcher 是执行入口，continuations 是后续入口。atoms.effects 仅列本规则后端与原子后端的交集。context 单列宿主上下文。离线程序没有已安装入口。
3. 按 kind 查 [结构与分发位置](handlers.jsonl)。unique 为唯一结构，branches 记录规则限定的结构、字段和值。skillSites 首项是结构 ID，后续为技能级构造位置下标。unresolvedShape 表示无法按规则确定结构，不能把同类结构全部视作命中。

4. handlers 中的 sites.direct 引用 producers 下标。sites.factory 的两个下标依次定位生产者与该生产者的 payloads 实参，保留实际回调位置。branches 与 parameters 保留结构分支、参数及技能归属。原子路径另用 offlineReferences 反查离线程序，不纳入已安装引用。

5. 共享编号按技能键拆分来源与衍生阶段。scope.hostEffects 是宿主直接调用，requiresSpent 指向须已发动的授予来源。inline 为没有直接入队效果时的同步结果。

6. training 按正文指纹标出 15 个版本的训练模式参考。只供对照原生处理函数与边界，不作为正式规则。

## 已审核来源表达式

有 119 个版本按正文指纹保留结构化表达式。expression.operands 记录时机、区域、数量和方向等参数，links 给出主要动作对应的原子和本版本规则编号。其中 40 个有对应程序。空编号表示只有需求，不能沿用同名技能的入口。表达式优先于模型候选。

## 分句复核

本轮使用 gpt-4.1-2025-04-14 对 2647 个版本的 4905 个正文分句逐句筛选。核对本版修订原文 2647 个。相同正文、类型和分句证据必须产生一致的候选集合。类型栏的标签单列为 typeTags，位置 0 不计入正文。

按 review.parts 的 position 查分句。suggested 是本句标签范围内的契约候选。对费用、触发方向、次数等另核对分句标签，证据不足的建议记入 withheld，不作为候选。按候选 ID 查 [原子路径](atom-routes.jsonl)，native 仅列直接后端，references 以技能键与规则编号指向 [已安装规则](rule-routes.jsonl)。规则的上下文和后续入口可能由多个操作共享。只有版本自身的 rules 可作为该版本程序证据。

共有 3612 句有候选。另列 [待核分句](pending.jsonl) 4383 句，包含未选中对应操作的需求 unmapped 和模型提出的待核维度 review，也保留被拦下的建议，各类可重叠。无待核提示也不代表语义等价。共有 33 个版本正文相同、类型或分句证据不同且候选集不一致，标为 conflictingText。

## 整条规则补充核对

[逐版说明](components.md)覆盖 263 个无程序且无来源表达式的版本，含后来通过分句复核的条目。其中 181 个识别出可复用的局部动作，82 个未识别到合适组件。wholeRule 记录局部候选与限制，不更改分句证据、能力登记或运行时。

## 来源缺失

- 疑蒋干 / 窥目 / 经典，修订 37845

## 缺少规则见证或只有转换路径

[逐项版本与分句](gaps.jsonl)按需求汇总，同一版本可命中多项。未绑定程序与引擎缺少能力分开统计。

|标签|证据|版本数|限制|
|---|---|---:|---|
|card.shuffle|gap|3|摸牌耗尽时宿主可洗牌，但缺少可显式指定洗牌范围、时机和插入位置的候选原子。|
|card.distributeAttached|gap|3|已有拆取附牌和临时发牌，两者均未见证把指定附牌集合逐份分给多个收件人的流程。|
|card.classify|gap|30|已见证普通牌类过滤，缺少伤害类判据与材料中特殊分类别名的可执行定义。|
|armor.lose|gap|4|伤害吸收护甲和主动移除或消费护甲的成本语义不同，尚无后一种规则的见证。|
|resource.gain|gap|24|既有受限标记计量未定义蓄力、道心或铸造值的增量、归属与触发。|
|resource.spend|gap|23|缺少上述资源的可选消费量、支付时点及余额不足时的行为定义。|
|resource.limit|gap|5|尚无用于蓄力值上限调整、减半取整和同步余额的见证。|
|resource.overflow|gap|1|尚无超额蓄力结转、弃去或转换为其他效果的规则见证。|
|query.healthFloor|gap|3|当前伤害阈值查询未见证体力差值与最小值钳制的组合。|
|resource.query|gap|19|既有标记余额检查未绑定蓄力与道心的已消耗量、上限、满值或阈值语义。|
|turn.interrupt|gap|1|跳过阶段不等于终止回合，未找到可处理当前栈和清理义务的回合中断原子。|
|turn.extra|lowering|41|本路径尚无当前产品规则引用，额外阶段、插队优先级与嵌套须另验。|
|relation.seat|gap|10|按座次遍历不能证明支持交换座位、改变座次或重建回合顺序。|
|character.transform|gap|2|未找到可切换武将身份并迁移技能、状态和体力的已安装原子。|
|history.phaseInjury|gap|3|回合内来源伤害总量无法回答本阶段目标、技能拥有者或全场是否有人受到过伤害。|
|zone.disableJudgement|gap|3|移除判定区中的牌不会废止判定区，缺少封印与恢复区域的见证。|
|zone.disableEquipment|gap|4|装备离开或重装不等于废除装备区，缺少区域失效和恢复的见证。|
|rule.unlimitedTarget|gap|5|分别存在全局次数和距离豁免，未找到对指定对象同时解除两项限制的已安装规则。|
|card.remove|gap|8|既有弃牌、附牌和处理区移动不涵盖将牌永久移出本局的生命周期。|
|query.wounded|gap|1|现有过滤器判断真实受伤状态，缺少将角色视为已受伤或未受伤的替代查询。|
|skill.virtual|gap|32|现有派生授予会实际改变技能所有权，缺少仅在查询时视为拥有技能的见证。|
|card.introduce|gap|23|未见证从游戏外创建实体牌、登记唯一身份并按规则洗入牌堆的操作。|
|equipment.virtual|gap|8|安装真实装备或使用视为牌均未见证无需实体装备的持续装备效果。|
|relation.ally|gap|12|固定势力筛选不等于阵营关系，尚缺多模式友方判定和人数统计。|
|choice.predict|gap|3|双方密选无法替代对后续结果的预测、记录和验证。|
|skill.amplify|gap|1|单项伤害或回复增益不能证明可对整段技能中的每个数值统一加成。|
|rule.increaseHandLimit|gap|1|有按回合增加手牌上限的实例，但没有同时永久提升手牌上限与使用次数的规则见证。|
|card.repeatResolution|gap|6|再次声明一次用牌和逐点触发均不能复用已结算用牌的完整目标及状态。|
|card.gainNamed|gap|16|牌类及点数检索没有绑定任意指定名称，材料中的引号也可能指代附牌或标记。|
|damage.adjustChain|gap|3|已登记的一般伤害增减没有限定为传导分支，尚无专用的链式传播修改证据。|
|health.set|gap|23|定量回复和上限调整均未见证将当前体力或上限直接置为目标值。|
|character.removeDeputy|gap|4|未找到移除副将及清理其技能、体力和明暗置状态的已安装规则。|
|choice.requireWhen|gap|1|仅见开局必须选择角色的固定程序，未见证同一技能按条件从可选切换至必须发动。|
|query.formation|gap|6|座次序列不能替代同一队列判定，缺少队列边界、阵营和明置条件。|
|character.conceal|gap|1|背面朝上和武将暗置语义不同，尚无主副将暗置及权限变更的证据。|
|rule.blockReveal|gap|3|现有用牌禁止没有约束武将明置，缺少禁止与恢复的规则实例。|
|query.factionCount|gap|22|固定势力筛选和单角色势力判断没有给出全场、存活、已明置或入选角色的不同势力数。|
|query.factionSize|gap|4|现有固定势力筛选未见证大小势力比较、并列和特殊阵营。|
|query.matchFaction|gap|39|选择固定势力的角色不能替代实时比较两人的势力，尚缺隐藏、变更和同势力判定的见证。|
|query.handSum|gap|1|比较双方手牌数与计算两人的手牌数之和不同，尚无后者的查询见证。|
|query.halfDown|gap|7|没有找到按半数向下取整并将结果传给后续步骤的已安装规则。|
|card.distributeDiscard|gap|2|缺少将弃牌集合按阵营逐人分配或随机分配，并记录随机状态和分配顺序的见证。|
|card.attachDiscard|gap|3|拿回弃牌和从手牌或牌堆设置附牌不能代替将刚入弃牌堆的同一张牌直接转为附牌。|
|query.rangeCount|gap|4|检查是否全员近距不等于统计攻击范围内角色数，尚无后者的数值查询。|
|card.takeEach|gap|2|选择单一座位取牌与逐座位展示均未见证对每名其他角色各取一张区域牌。|
|card.keepAndDiscard|gap|2|选择若干牌弃置和反向选择保留牌后自动弃其余牌是不同决策，后者尚缺见证。|
|character.drawReserve|gap|1|当前实体牌堆随机选择没有覆盖剩余武将牌池、去重与访客身份。|
|character.replenishReserve|gap|1|没有从剩余武将牌中按指定上限补足空位的已安装规则。|
|character.removeVisitor|gap|1|缺少移除访客、撤销其授权及相关补偿结算的规则实例。|
|skill.invokeBorrowed|gap|1|预设派生授予未见证从访客获取规则并按原触发窗口调用。|
|skill.acquireByFaction|gap|3|身份过滤没有决定可获得的技能，尚无按当前势力动态选择授予集合的规则。|
|skill.acquireMissing|gap|5|授予固定派生技能未见证排除已有技能后计算待授予的动态差集。|
|faction.change|gap|11|未找到同步更新势力及其相关关系、可用技能和目标条件的规则实例。|
