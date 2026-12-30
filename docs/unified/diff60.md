# 15 个经典版本的 60 条局部差异

从 [264 个局部输入](contracts.json) 中按原顺序筛出全部 differs 为真的记录。[下载 CSV](diff60.csv) 可筛选武将、技能与输入，并查看机器原值。

noname 列按固定提交源码转写，OpenSha 列来自已有局部契约记录。已核对规则和宿主文件指纹，未重跑对局。询问表示可以选择发动。局部构造不保证正常开局可达。相同原因在不同输入下分别计数。

## 110 谋甄姬 · 倾国

[原始规则](https://wiki.biligame.com/msgs/index.php?oldid=20436)　你可以将一张黑色手牌当【闪】使用或打出。

[noname 源码](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/standard/skill.js#L898) · [engine/atomic/queries.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/atomic/queries.ts#L34) · [engine/rules.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/rules.ts#L325)

材料能否在视为查询中转换成闪。只将可使用的存牌映射至 s，花色变化作为局部查询输入。谋版只读印刷色并排除存牌，同一技能的参考实现接受 hs 区且按生效颜色判断。

| 编号 | 局部输入 | noname 行为 | OpenSha 当前实现 | 修复建议 |
|---|---|---|---|---|
| 01 | 手牌，印刷♠，生效♥ | 不可当闪 | 可当闪 | 按持有者生效颜色过滤 |
| 02 | 手牌，印刷♥，生效♠ | 可当闪 | 不可当闪 | 按持有者生效颜色过滤 |
| 03 | 可用存牌，印刷♠，生效♠ | 可当闪 | 不可当闪 | 按持有者生效颜色过滤，纳入可用存牌区 |
| 04 | 可用存牌，印刷♥，生效♠ | 可当闪 | 不可当闪 | 按持有者生效颜色过滤，纳入可用存牌区 |

## 392 谋夏侯惇 · 刚烈

[原始规则](https://wiki.biligame.com/msgs/index.php?oldid=43277)　当你受到伤害后，你可以选择一项： 【1】弃置你或者伤害来源的一张牌；然后若此牌为黑色，则你执行【选项2】； 【2】对伤害来源造成1点伤害；然后若你的手牌数与其相等，则你执行【选项1】。

[noname 源码](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/sb/skill.js#L3299) · [engine/atomic/counters.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/atomic/counters.ts#L67) · [engine/skill-dsl/counters.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/skill-dsl/counters.ts#L62)

伤害来源有效性、弃牌及伤害后的续接。局部挂起帧，双方有可弃牌且存活，追加弃牌时选择执行。参考实现要求伤害来源在场。黑色弃牌与伤害后等手牌可以继续交替。宿主在追加分支后停止，并允许无来源时弃自己的牌。

| 编号 | 局部输入 | noname 行为 | OpenSha 当前实现 | 修复建议 |
|---|---|---|---|---|
| 05 | 没有伤害来源 | 不询问 | 允许弃自己的牌 | 询问前检查来源在场 |
| 06 | 追加弃置黑牌 | 再进入伤害分支 | 弃牌后停止 | 每次弃牌后都按颜色续接 |
| 07 | 弃牌后由席4对席1造成1伤害 | 保留伤害后手牌比较 | 伤害正确，未安排比较 | 伤害结算后比较手牌，相等再询问弃牌 |

## 396 谋夏侯惇 · 清俭

[原始规则](https://wiki.biligame.com/msgs/index.php?oldid=43168)　每轮每名角色限一次，当一名角色一次性仅弃置一张牌后，你可以令其获得之，然后你摸一张牌。

[noname 源码](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/sb/skill.js#L3429) · [engine/atomic/apply.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/atomic/apply.ts#L37) · [engine/atomic/records.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/atomic/records.ts#L196) · [engine/atomic/refunds.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/atomic/refunds.ts#L62) · [engine/game.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/game.ts#L157)

是否可询问返还，假定同一轮且牌仍在弃牌堆。按每个角色本轮使用记录与该次弃置数量判断。明确弃置的费用同样触发，宿主只接受强制手牌弃置。未包括使用、默付或替换装备。

| 编号 | 局部输入 | noname 行为 | OpenSha 当前实现 | 修复建议 |
|---|---|---|---|---|
| 08 | 本轮未用，作为费用弃1张手牌，仍在弃牌堆 | 询问返还 | 不询问 | 按弃置事件及张数判断，保留每轮每人限制，排除非弃置支付 |
| 09 | 本轮未用，作为费用弃1张装备区牌，仍在弃牌堆 | 询问返还 | 不询问 | 按弃置事件及张数判断，保留每轮每人限制，排除非弃置支付 |

## 560 谋夏侯渊 · 整辎

[原始规则](https://wiki.biligame.com/msgs/index.php?oldid=30022)　回合结束时，若你于本回合造成了大于等于X点伤害（X为你的体力值），你可以回复1点体力并复原武将牌。

[noname 源码](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/sb/skill.js#L1286) · [content/phase-hooks.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/content/phase-hooks.ts#L12) · [engine/game.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/game.ts#L191) · [engine/atomic/phase-costs.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/atomic/phase-costs.ts#L39)

本回合的询问与执行后的体力、连环及翻面。注入伤害总量、姿态和跳阶段条件，再由宿主推进。参考实现要求已受伤，回合结束时判断。宿主在结束阶段入口判断，满体力仍可询问，跳过结束阶段时错过回合结束询问。

| 编号 | 局部输入 | noname 行为 | OpenSha 当前实现 | 修复建议 |
|---|---|---|---|---|
| 10 | 体力3/4，造成3伤害，跳过结束阶段 | 询问 | 不询问 | 改在回合结束检查，要求已受伤且伤害达标 |
| 11 | 体力3/4，造成4伤害，跳过结束阶段 | 询问 | 不询问 | 改在回合结束检查，要求已受伤且伤害达标 |
| 12 | 体力4/4，造成4伤害，正常进入结束阶段 | 不询问 | 询问 | 改在回合结束检查，要求已受伤且伤害达标 |
| 13 | 体力4/4，造成5伤害，正常进入结束阶段 | 不询问 | 询问 | 改在回合结束检查，要求已受伤且伤害达标 |

## 561 谋夏侯渊 · 神速

[原始规则](https://wiki.biligame.com/msgs/index.php?oldid=29815)　回合开始时，你可以选择任意个选项：1.跳过判定阶段和摸牌阶段；2.跳过摸牌阶段和出牌阶段；3.跳过出牌阶段和弃牌阶段。 你每以此法选择一项，便视为使用一张无距离限制的任意一种【杀】（不可连续指定相同的目标）。 若你跳过了出牌阶段，对应的【杀】不可响应；若你选择跳过的阶段有所重复，你翻面。

[noname 源码](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/sb/skill.js#L1120) · [content/phase-hooks.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/content/phase-hooks.ts#L12) · [engine/game.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/game.ts#L191) · [engine/atomic/phase-costs.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/atomic/phase-costs.ts#L39)

询问与准备阶段的先后、跳阶段并集、首张杀前的姿态与响应限制、相邻目标排除。起始正面且无预先跳过。宿主进入准备阶段才询问，有重叠费用时首张杀之前已翻面。参考实现在回合开始询问，完成杀的循环后才翻面。

| 编号 | 局部输入 | noname 行为 | OpenSha 当前实现 | 修复建议 |
|---|---|---|---|---|
| 14 | 首次询问时点 | 尚未进入准备阶段 | 已进入准备阶段 | 移至回合开始事件 |
| 15 | 选择①②，首杀前 | 正面 | 已翻面 | 记录阶段重叠，全部杀结算后再翻面 |
| 16 | 选择②③，首杀前 | 正面 | 已翻面 | 记录阶段重叠，全部杀结算后再翻面 |
| 17 | 选择①②③，首杀前 | 正面 | 已翻面 | 记录阶段重叠，全部杀结算后再翻面 |

## 1482 曹纯 · 缮甲

[原始规则](https://wiki.biligame.com/msgs/index.php?oldid=43400)　出牌阶段限一次，你可以摸三张牌并弃置X张牌（X为3-本局游戏你装备区里失去过的牌数且X至少为0）；然后若你未以此法失去过： 【基本牌】，你可以视为使用一张不计入使用次数且无次数限制的普通【杀】； 【锦囊牌】，你此阶段使用牌无距离限制。

[noname 源码](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/mobile/skill.js#L3134) · [engine/skill-dsl/collection-book.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/skill-dsl/collection-book.ts#L27) · [engine/intent.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/intent.ts#L228)

本阶段是否获得技能的距离放宽，基本牌取杀。采用出牌阶段限一次且按装备区失牌数计算的手机版本。按实际 phaseChange 到期处理。未弃锦囊时本阶段杀也受益，宿主只放宽锦囊类。

| 编号 | 局部输入 | noname 行为 | OpenSha 当前实现 | 修复建议 |
|---|---|---|---|---|
| 18 | 只弃装备，本阶段用杀 | 无距离限制 | 仍受距离限制 | 未弃锦囊时对所有用牌放宽距离，阶段切换清除 |

## 1841 吴懿 · 奔袭

[原始规则](https://wiki.biligame.com/msgs/index.php?oldid=38822)　①当你于回合内使用牌时，本回合你计算与其他角色的距离-1； ②你的回合内，若你计算与所有其他角色的距离均为1，你无视其他角色的防具且使用【杀】时可以多选择一个目标。

[noname 源码](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/yijiang/skill.js#L7014) · [engine/atomic/history.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/atomic/history.ts#L103) · [engine/responses.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/responses.ts#L128) · [engine/use.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/use.ts#L167)

五人无坐骑，首张使用后 [距离减值, 杀额外目标数, 无视防具]。普通闪响应在本回合也构成使用。宿主响应历史只接纳无懈可击。未模拟引出本回合闪的整条事件链。

| 编号 | 局部输入 | noname 行为 | OpenSha 当前实现 | 修复建议 |
|---|---|---|---|---|
| 19 | 五人无坐骑，自己回合首张用牌为闪 | 距离减1，杀可多选1人，无视防具 | 距离不减，两个收益均无 | 把使用闪计入本回合用牌史，再重算距离和收益 |

## 1935 马超 · 铁骑

[原始规则](https://wiki.biligame.com/msgs/index.php?oldid=19866)　当你使用【杀】指定一名角色为目标后，你可以进行一次判定，若结果为红色，该角色不能使用【闪】响应此【杀】。

[noname 源码](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/standard/skill.js#L1504) · [engine/use.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/use.ts#L239) · [engine/atomic/events.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/atomic/events.ts#L268)

普通杀指定单个目标后，是否询问判定。目标没有闪仍可触发。局部装备藤甲后，宿主先免疫，跳过指定目标后的判定机会。

| 编号 | 局部输入 | noname 行为 | OpenSha 当前实现 | 修复建议 |
|---|---|---|---|---|
| 20 | 普通杀指定藤甲目标，无闪 | 先询问判定 | 藤甲先免疫，跳过询问 | 在指定目标后、藤甲免疫前处理铁骑 |
| 21 | 普通杀指定藤甲目标，有闪 | 先询问判定 | 藤甲先免疫，跳过询问 | 在指定目标后、藤甲免疫前处理铁骑 |

## 1976 夏侯惇 · 刚烈

[原始规则](https://wiki.biligame.com/msgs/index.php?oldid=20131)　当你受到伤害后，你可以进行一次判定，若结果不为♥️，伤害来源选择一项：1.弃置两张手牌；2.受到你对其造成的1点伤害。

[noname 源码](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/standard/skill.js#L473) · [engine/skills.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/skills.ts#L91) · [engine/atomic/events.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/atomic/events.ts#L61)

受伤者存活，一次伤害发起的可选判定数。宿主在发起判定前即要求来源存活，导致无来源和来源已死时失去判定机会。

| 编号 | 局部输入 | noname 行为 | OpenSha 当前实现 | 修复建议 |
|---|---|---|---|---|
| 22 | 来源已死，单次受伤1点 | 可判定1次 | 无判定 | 先允许判定，仅在执行对来源的后续效果前检查在场 |
| 23 | 来源已死，单次受伤2点 | 可判定1次 | 无判定 | 先允许判定，仅在执行对来源的后续效果前检查在场 |
| 24 | 无来源，单次受伤1点 | 可判定1次 | 无判定 | 先允许判定，仅在执行对来源的后续效果前检查在场 |
| 25 | 无来源，单次受伤2点 | 可判定1次 | 无判定 | 先允许判定，仅在执行对来源的后续效果前检查在场 |

## 2052 貂蝉 · 离间

[原始规则](https://wiki.biligame.com/msgs/index.php?oldid=20517)　出牌阶段限一次，你可以弃置一张牌，依次选择两名男性其他角色，令后者视为对前者使用一张【决斗】。

[noname 源码](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/standard/skill.js#L2255) · [engine/atomic/actions.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/atomic/actions.ts#L75) · [engine/skill-dsl/actions.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/skill-dsl/actions.ts#L48) · [engine/effects.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/effects.ts#L241)

[决斗来源, 目标] 或第二人能否入选。第二名必须能对第一名使用决斗。宿主反向检查和结算。此投影只含候选资格与决斗方向，未验证 nowuxie。

| 编号 | 局部输入 | noname 行为 | OpenSha 当前实现 | 修复建议 |
|---|---|---|---|---|
| 26 | 先选席1，再选席2 | 席2对席1决斗 | 席1对席2决斗 | 令后选者使用决斗，先选者为目标 |
| 27 | 先选席1，再选席2，仅后者对前者合法 | 后者可选 | 后者不可选 | 按后选者能否对先选者使用决斗过滤 |
| 28 | 先选席1，再选席2，仅前者对后者合法 | 后者不可选 | 后者可选 | 按后选者能否对先选者使用决斗过滤 |
| 29 | 先选席2，再选席1 | 席1对席2决斗 | 席2对席1决斗 | 令后选者使用决斗，先选者为目标 |
| 30 | 先选席2，再选席1，仅后者对前者合法 | 后者可选 | 后者不可选 | 按后选者能否对先选者使用决斗过滤 |
| 31 | 先选席2，再选席1，仅前者对后者合法 | 后者不可选 | 后者可选 | 按后选者能否对先选者使用决斗过滤 |

## 2098 羊祜 · 明伐

[原始规则](https://wiki.biligame.com/msgs/index.php?oldid=11379)　①结束阶段，你可以展示一张牌。 你的下个回合的首个出牌阶段开始时，若你未失去此牌（不包括使用装备而失去），你可以用此牌与一名其他角色进行拼点，若你：赢，你获得其一张牌，并随机获得牌堆中一张点数为X的牌（X为你拼点的牌的点数-1）；没赢，本回合你不能对其他角色使用牌。 ②当你拼点的牌亮出后，你令此牌的点数+2。

[noname 源码](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/shiji/skill.js#L7030) · [engine/atomic/staged.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/atomic/staged.ts#L102) · [engine/abilities/private-compare.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/abilities/private-compare.ts#L26) · [engine/atomic/challenges.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/atomic/challenges.ts#L188)

无其他点数修正时的拼点点数，按现行上限 13。非多目标重复轮次的双人拼点，双方身份均适用加二且上限为 13。被挑战时宿主读取印刷点数。此次不推断其他技能修正或多目标拼点行为。

| 编号 | 局部输入 | noname 行为 | OpenSha 当前实现 | 修复建议 |
|---|---|---|---|---|
| 32 | 被发起双人拼点，牌面1，无其他修正 | 按3点 | 按1点 | 亮牌后双方共用点数修正，持有者加2，最高13 |
| 33 | 被发起双人拼点，牌面2，无其他修正 | 按4点 | 按2点 | 亮牌后双方共用点数修正，持有者加2，最高13 |
| 34 | 被发起双人拼点，牌面3，无其他修正 | 按5点 | 按3点 | 亮牌后双方共用点数修正，持有者加2，最高13 |
| 35 | 被发起双人拼点，牌面4，无其他修正 | 按6点 | 按4点 | 亮牌后双方共用点数修正，持有者加2，最高13 |
| 36 | 被发起双人拼点，牌面5，无其他修正 | 按7点 | 按5点 | 亮牌后双方共用点数修正，持有者加2，最高13 |
| 37 | 被发起双人拼点，牌面6，无其他修正 | 按8点 | 按6点 | 亮牌后双方共用点数修正，持有者加2，最高13 |
| 38 | 被发起双人拼点，牌面7，无其他修正 | 按9点 | 按7点 | 亮牌后双方共用点数修正，持有者加2，最高13 |
| 39 | 被发起双人拼点，牌面8，无其他修正 | 按10点 | 按8点 | 亮牌后双方共用点数修正，持有者加2，最高13 |
| 40 | 被发起双人拼点，牌面9，无其他修正 | 按11点 | 按9点 | 亮牌后双方共用点数修正，持有者加2，最高13 |
| 41 | 被发起双人拼点，牌面10，无其他修正 | 按12点 | 按10点 | 亮牌后双方共用点数修正，持有者加2，最高13 |
| 42 | 被发起双人拼点，牌面11，无其他修正 | 按13点 | 按11点 | 亮牌后双方共用点数修正，持有者加2，最高13 |
| 43 | 被发起双人拼点，牌面12，无其他修正 | 按13点 | 按12点 | 亮牌后双方共用点数修正，持有者加2，最高13 |

## 2195 程昱 · 设伏

[原始规则](https://wiki.biligame.com/msgs/index.php?oldid=43416)　①结束阶段，你可以扣置一张牌并记录一个非装备牌牌名，称为“伏兵”； ②你的回合外，当其他角色使用牌时，你可以移去一张记录名称相同的“伏兵”，令此牌无效并摸一张牌。

[noname 源码](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/mobile/skill.js#L2596) · [engine/atomic/reserves.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/atomic/reserves.ts#L50) · [engine/use.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/use.ts#L170) · [engine/responses.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/responses.ts#L128)

能否记录该名称，或回合外是否可对他人的对应使用发动。同名伏兵不得重复。宿主把属性杀独立列名，且闪和无懈可击的响应路径没有触发同名伏兵。

| 编号 | 局部输入 | noname 行为 | OpenSha 当前实现 | 修复建议 |
|---|---|---|---|---|
| 44 | 未记录杀，尝试记录火杀 | 不单列该名称 | 允许单独记录 | 将属性杀归为杀，按基础牌名去重 |
| 45 | 未记录杀，尝试记录雷杀 | 不单列该名称 | 允许单独记录 | 将属性杀归为杀，按基础牌名去重 |
| 46 | 已记录杀，尝试记录火杀 | 不单列该名称 | 允许单独记录 | 将属性杀归为杀，按基础牌名去重 |
| 47 | 已记录杀，尝试记录雷杀 | 不单列该名称 | 允许单独记录 | 将属性杀归为杀，按基础牌名去重 |
| 48 | 回合外有同名伏兵，他人使用无懈可击 | 可发动设伏 | 无发动窗口 | 响应中的使用也派发用牌事件，结算前询问设伏 |
| 49 | 回合外有同名伏兵，他人使用闪 | 可发动设伏 | 无发动窗口 | 响应中的使用也派发用牌事件，结算前询问设伏 |

## 2320 裴秀 · 行图

[原始规则](https://wiki.biligame.com/msgs/index.php?oldid=29424)　当你使用一张牌时，若此牌的点数为你使用的上一张牌的点数：约数，你摸一张牌；倍数，你使用此牌无次数限制。

[noname 源码](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/mobile/skill.js#L21941) · [engine/atomic/sets.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/atomic/sets.ts#L165) · [engine/responses.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/responses.ts#L130) · [engine/use.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/use.ts#L171)

[使用次数豁免条件或不适用，摸牌数，更新后点数]，0 表示没有前牌。响应杀使用闪应记为上一张牌，实际仅响应无懈更新。决斗打出的杀不更新。相同点数同时满足两种关系。未覆盖虚拟牌窗口。

| 编号 | 局部输入 | noname 行为 | OpenSha 当前实现 | 修复建议 |
|---|---|---|---|---|
| 50 | 无上张牌，使用2点闪 | 不摸，记2点 | 不摸，仍无记录 | 闪按使用处理，先检验约数再更新点数，排除纯打出 |
| 51 | 上张3点，使用2点闪 | 不摸，记2点 | 不摸，仍记3点 | 闪按使用处理，先检验约数再更新点数，排除纯打出 |
| 52 | 上张6点，使用2点闪 | 摸1张，记2点 | 不摸，仍记6点 | 闪按使用处理，先检验约数再更新点数，排除纯打出 |
| 53 | 上张12点，使用2点闪 | 摸1张，记2点 | 不摸，仍记12点 | 闪按使用处理，先检验约数再更新点数，排除纯打出 |

## 2373 谋曹操 · 奸雄

[原始规则](https://wiki.biligame.com/msgs/index.php?oldid=30531)　①游戏开始时，你可以获得至多2个“治世”标记； ②当你受到伤害后，你可以获得对你造成伤害的牌并摸1-X张牌（X为“治世”标记数），然后你可以移去1个“治世”标记。

[noname 源码](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/sb/skill.js#L9071) · [engine/atomic/claims.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/atomic/claims.ts#L65) · [engine/skill-dsl/claim-book.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/skill-dsl/claim-book.ts#L16)

初始选择集、[发动时可摸张数集合，能否放弃]、能否移除标记（独立窗口）。按指定参考实现，发动后摸固定 3−X 张。当前实现为 1 到 X 自选，零标记且无结算牌时无询问。初始仅比选择集及不重复，首回合准备与首回合前的时序不等价。

| 编号 | 局部输入 | noname 行为 | OpenSha 当前实现 | 修复建议 |
|---|---|---|---|---|
| 54 | 0个治世，无可获得的伤害牌 | 可放弃，发动摸3张 | 不询问 | 按谋版固定摸3−X张，独立判断可获得的牌，保留放弃 |
| 55 | 0个治世，有可获得的伤害牌 | 可放弃，发动摸3张 | 可放弃，发动摸0张 | 按谋版固定摸3−X张，独立判断可获得的牌，保留放弃 |
| 56 | 1个治世，无可获得的伤害牌 | 可放弃，发动摸2张 | 可放弃，发动摸1张 | 按谋版固定摸3−X张，独立判断可获得的牌，保留放弃 |
| 57 | 1个治世，有可获得的伤害牌 | 可放弃，发动摸2张 | 可放弃，发动摸1张 | 按谋版固定摸3−X张，独立判断可获得的牌，保留放弃 |
| 58 | 2个治世，无可获得的伤害牌 | 可放弃，发动摸1张 | 可放弃，发动摸1或2张 | 按谋版固定摸3−X张，独立判断可获得的牌，保留放弃 |
| 59 | 2个治世，有可获得的伤害牌 | 可放弃，发动摸1张 | 可放弃，发动摸1或2张 | 按谋版固定摸3−X张，独立判断可获得的牌，保留放弃 |

## 2628 许褚 · 裸衣

[原始规则](https://wiki.biligame.com/msgs/index.php?oldid=32681)　摸牌阶段，你可以少摸一张牌，然后本回合你为伤害来源的【杀】或【决斗】造成的基础伤害值+1。

[noname 源码](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/standard/skill.js#L649) · [engine/atomic/events.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/atomic/events.ts#L53) · [engine/game.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/game.ts#L244) · [engine/use.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/use.ts#L295) · [engine/responses.ts](https://github.com/Hubujiu/OpenSha/blob/736b237dbb02567765a2f150bc798091b2698e25/engine/responses.ts#L157)

非固定摸牌数下各分支的[摸牌张数，杀加伤，决斗加伤]，只观察直接伤害。正常两张时可放弃，摸牌数按查询结果减一。零张时仍可选加伤。零、一、三张为替换查询结果后的局部输入，不声称标准牌局均可达。未比较结束阶段开始时的失效时点。

| 编号 | 局部输入 | noname 行为 | OpenSha 当前实现 | 修复建议 |
|---|---|---|---|---|
| 60 | 非固定摸牌数为0 | 不能发动，无加伤 | 可不摸牌而令杀和决斗加伤1 | 要求非固定且应摸数大于0，成功少摸才加伤 |
