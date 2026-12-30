# P0 绑定契约

19 项绑定，264 个局部输入，15 项出现 60 个差异。其余仅在列出的输入内一致。原登记状态保留在[旧判读](adjudication.md)。

以 [noname 固定提交](https://github.com/libnoname/noname/tree/72aaba5314259c2a2adc0b759d38ad483c98c2d2) 中相应技能的行为解释歧义。按版本选择对应实现，将预期条件转写为独立函数，实际值来自 OpenSha 安装参数、合法动作或宿主函数。未运行完整 noname 对局。原四项的预期值均未改变。

[全部输入、输出、宿主位置和指纹](contracts.json) · [可执行入口](../../tools/skill-materials/witness/contracts.mjs)

运行 `node tools/skill-materials/witness/publish-contracts.mjs` 可离线重放。每个输入另有两个对照，将实际值换成预期应消除差异，注入不同类型的输出应触发差异。对照仅验证比较逻辑。

局部构造的事件、窗口或座位状态未必能从正常开局抵达。尤其裸衣的非固定零张摸牌只证明对应函数边界存在差别。奸雄按所选谋曹操版本计算，材料和参考实现的摸牌数不同。请按下列前提解释差异，不能外推整技一致率。

## 110 倾国（差异 4/12）

[材料修订 20436](https://wiki.biligame.com/msgs/index.php?oldid=20436) · [参考实现](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/standard/skill.js#L898)

材料能否在视为查询中转换成闪。只将可使用的存牌映射至 s，花色变化作为局部查询输入。。谋版只读印刷色并排除存牌，同一技能的参考实现接受 hs 区且按生效颜色判断。

apps/core/character/standard/skill.js#L898 qingguo；standard/character.js#L70 与 sb/character.js#L226 均绑定此键。apps/core/noname/get/index.js#L3436 按持有者修正花色，#L3931 区分 h、s。

输入 `{"zone":"hand","printedSuit":"♠","effectiveSuit":"♥"}`，预期 `false`，实际 `true`。

## 392 刚烈（差异 3/10）

[材料修订 43277](https://wiki.biligame.com/msgs/index.php?oldid=43277) · [参考实现](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/sb/skill.js#L3299)

伤害来源有效性、弃牌及伤害后的续接。局部挂起帧，双方有可弃牌且存活，追加弃牌时选择执行。。参考实现要求伤害来源在场。黑色弃牌与伤害后等手牌可以继续交替。宿主在追加分支后停止，并允许无来源时弃自己的牌。

apps/core/character/sb/skill.js#L3299 sbganglie，#L3404 起两个分支交替调用。sb/character.js#L85 绑定。

输入 `{"axis":"menu","hasSource":false}`，预期 `false`，实际 `true`。

## 396 清俭（差异 2/12）

[材料修订 43168](https://wiki.biligame.com/msgs/index.php?oldid=43168) · [参考实现](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/sb/skill.js#L3429)

是否可询问返还，假定同一轮且牌仍在弃牌堆。按每个角色本轮使用记录与该次弃置数量判断。明确弃置的费用同样触发，宿主只接受强制手牌弃置。未包括使用、默付或替换装备。

libnoname/noname@72aaba5314259c2a2adc0b759d38ad483c98c2d2 apps/core/character/sb/skill.js#L3429 sbqingjian，sb/character.js#L90。apps/core/noname/library/element/content.ts#L6284 明确弃置的失去事件按 discard 分类，#L11925 的 cards2 包括手牌及装备。

输入 `{"cause":"cost","zone":"hand","count":1,"used":false}`，预期 `true`，实际 `false`。

## 560 整辎（差异 4/14）

[材料修订 30022](https://wiki.biligame.com/msgs/index.php?oldid=30022) · [参考实现](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/sb/skill.js#L1286)

本回合的询问与执行后的体力、连环及翻面。注入伤害总量、姿态和跳阶段条件，再由宿主推进。。参考实现要求已受伤，回合结束时判断。宿主在结束阶段入口判断，满体力仍可询问，跳过结束阶段时错过回合结束询问。

apps/core/character/sb/skill.js#L1286 sbzhengzi，sb/character.js#L27 绑定。apps/core/noname/library/element/content.ts#L4939 在阶段列表完成后触发 phaseEnd。

输入 `{"axis":"offer","hp":3,"dealt":3,"skipEnd":true}`，预期 `true`，实际 `false`。

## 561 神速（差异 4/25）

[材料修订 29815](https://wiki.biligame.com/msgs/index.php?oldid=29815) · [参考实现](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/sb/skill.js#L1120)

询问与准备阶段的先后、跳阶段并集、首张杀前的姿态与响应限制、相邻目标排除。起始正面且无预先跳过。。宿主进入准备阶段才询问，有重叠费用时首张杀之前已翻面。参考实现在回合开始询问，完成杀的循环后才翻面。

apps/core/character/sb/skill.js#L1120 sbshensu，sb/character.js#L27 绑定。apps/core/noname/library/element/content.ts#L4867 的 phaseBegin 早于阶段列表。技能在杀循环结束后翻面。

输入 `{"axis":"already-entered-prepare-when-offered"}`，预期 `false`，实际 `true`。

## 1287 倾国（差异 0/12）

[材料修订 20087](https://wiki.biligame.com/msgs/index.php?oldid=20087) · [参考实现](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/standard/skill.js#L898)

材料能否在视为查询中转换成闪。只将可使用的存牌映射至 s，花色变化作为局部查询输入。。标准版在手牌、可使用存牌及装备对照中按生效颜色筛选，与参考实现的材料范围一致。

apps/core/character/standard/skill.js#L898 qingguo；standard/character.js#L70 与 sb/character.js#L226 均绑定此键。apps/core/noname/get/index.js#L3436 按持有者修正花色，#L3931 区分 h、s。

## 1482 缮甲（差异 1/12）

[材料修订 43400](https://wiki.biligame.com/msgs/index.php?oldid=43400) · [参考实现](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/mobile/skill.js#L3134)

本阶段是否获得技能的距离放宽，基本牌取杀。采用出牌阶段限一次且按装备区失牌数计算的手机版本。按实际 phaseChange 到期处理。未弃锦囊时本阶段杀也受益，宿主只放宽锦囊类。

libnoname/noname@72aaba5314259c2a2adc0b759d38ad483c98c2d2 apps/core/character/mobile/skill.js#L3134 mbshanjia，mobile/character.js#L134。#L3201 的标记在 phaseChange 到期，#L3251 的 targetInRange 不区分牌类。

输入 `{"paid":"装备","current":true,"family":"基本"}`，预期 `true`，实际 `false`。

## 1841 奔袭（差异 1/5）

[材料修订 38822](https://wiki.biligame.com/msgs/index.php?oldid=38822) · [参考实现](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/yijiang/skill.js#L7014)

五人无坐骑，首张使用后 [距离减值, 杀额外目标数, 无视防具]。普通闪响应在本回合也构成使用。宿主响应历史只接纳无懈可击。未模拟引出本回合闪的整条事件链。

apps/core/character/yijiang/skill.js#L7014 benxi 按当前回合 countUsed()。apps/core/card/standard.js#L165 使用闪，apps/core/noname/library/element/content.ts#L10004 计入使用统计。

输入 `{"kind":"evade","ownTurn":true}`，预期 `[1,1,true]`，实际 `[0,0,false]`。

## 1935 铁骑（差异 2/4）

[材料修订 19866](https://wiki.biligame.com/msgs/index.php?oldid=19866) · [参考实现](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/standard/skill.js#L1504)

普通杀指定单个目标后，是否询问判定。目标没有闪仍可触发。局部装备藤甲后，宿主先免疫，跳过指定目标后的判定机会。

apps/core/character/standard/skill.js#L1504 tieji useCardToPlayered 只要求杀，早于 apps/core/card/extra.js#L1280 tengjia3 的 shaBefore。

输入 `{"armor":true,"dodge":false}`，预期 `true`，实际 `false`。

## 1976 刚烈（差异 4/6）

[材料修订 20131](https://wiki.biligame.com/msgs/index.php?oldid=20131) · [参考实现](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/standard/skill.js#L473)

受伤者存活，一次伤害发起的可选判定数。宿主在发起判定前即要求来源存活，导致无来源和来源已死时失去判定机会。

apps/core/character/standard/skill.js#L473 ganglie damageEnd 发起判定，仅判定后追加效果才要求来源在场。

输入 `{"state":"dead","amount":1}`，预期 `1`，实际 `0`。

## 2052 离间（差异 6/10）

[材料修订 20517](https://wiki.biligame.com/msgs/index.php?oldid=20517) · [参考实现](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/standard/skill.js#L2255)

[决斗来源, 目标] 或第二人能否入选。第二名必须能对第一名使用决斗。宿主反向检查和结算。此投影只含候选资格与决斗方向，未验证 nowuxie。

libnoname/noname@72aaba5314259c2a2adc0b759d38ad483c98c2d2 apps/core/character/standard/skill.js#L2255 lijian，standard/character.js#L188。filterTarget 与 useCard 均由第二名指向第一名。

输入 `{"first":1,"second":2,"axis":"order"}`，预期 `[2,1]`，实际 `[1,2]`。

## 2098 明伐（差异 12/26）

[材料修订 11379](https://wiki.biligame.com/msgs/index.php?oldid=11379) · [参考实现](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/shiji/skill.js#L7030)

无其他点数修正时的拼点点数，按现行上限 13。非多目标重复轮次的双人拼点，双方身份均适用加二且上限为 13。被挑战时宿主读取印刷点数。此次不推断其他技能修正或多目标拼点行为。

libnoname/noname@72aaba5314259c2a2adc0b759d38ad483c98c2d2 apps/core/character/shiji/skill.js#L7030 mingfa，shiji/character.js#L163。#L7134 的 mingfa_add 监听发起方及目标，#L7145 分别修改 num1 或 num2。

输入 `{"role":"other-target","base":1}`，预期 `3`，实际 `1`。

## 2156 励战（差异 0/10）

[材料修订 36458](https://wiki.biligame.com/msgs/index.php?oldid=36458) · [参考实现](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/sp/skill.js#L36348)

结束阶段入口，当前可选的伤者座次列表。对齐结束阶段开始时的候选筛选。前两例由骁果先结算的实际路径生成，未要求不同引擎同一时点的多技能优先级完全相同。

apps/core/character/sp/skill.js#L36348 lizhan phaseJieshuBegin 按当时已受伤者筛选，非结束阶段结束后。

## 2195 设伏（差异 6/20）

[材料修订 43416](https://wiki.biligame.com/msgs/index.php?oldid=43416) · [参考实现](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/mobile/skill.js#L2596)

能否记录该名称，或回合外是否可对他人的对应使用发动。同名伏兵不得重复。宿主把属性杀独立列名，且闪和无懈可击的响应路径没有触发同名伏兵。

apps/core/character/mobile/skill.js#L2596 mbshefu / mbshefu_exclude 按移去并摸一张的版本选取。getList 去重并排除属性杀的独立牌名，exclude 检查 global useCard。apps/core/card/standard.js#L165 及 #L4344 分别使用闪及无懈可击。

输入 `{"recorded":false,"name":"火杀"}`，预期 `false`，实际 `true`。

## 2320 行图（差异 4/32）

[材料修订 29424](https://wiki.biligame.com/msgs/index.php?oldid=29424) · [参考实现](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/mobile/skill.js#L21941)

[使用次数豁免条件或不适用，摸牌数，更新后点数]，0 表示没有前牌。响应杀使用闪应记为上一张牌，实际仅响应无懈更新。决斗打出的杀不更新。相同点数同时满足两种关系。未覆盖虚拟牌窗口。

apps/core/character/mobile/skill.js#L21941 xingtu，按 useCard 更新。apps/core/card/standard.js#L165 闪、#L4344 无懈均为 chooseToUse，#L2159 决斗打出杀为 chooseToRespond。

输入 `{"previous":0,"kind":"evade","rank":2}`，预期 `[null,0,2]`，实际 `[null,0,0]`。

## 2373 奸雄（差异 6/15）

[材料修订 30531](https://wiki.biligame.com/msgs/index.php?oldid=30531) · [参考实现](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/sb/skill.js#L9071)

初始选择集、[发动时可摸张数集合，能否放弃]、能否移除标记（独立窗口）。按指定参考实现，发动后摸固定 3−X 张。当前实现为 1 到 X 自选，零标记且无结算牌时无询问。初始仅比选择集及不重复，首回合准备与首回合前的时序不等价。

apps/core/character/sb/skill.js#L9071 sbjianxiong 与 #L9164 mark。谋曹操采用 3−标记数，与材料中的 1−X 有版本差异。未采用线下版本。

输入 `{"stage":"offer","marks":0,"material":false}`，预期 `[[3],true]`，实际 `[[],false]`。

## 2378 强袭（差异 0/19）

[材料修订 20696](https://wiki.biligame.com/msgs/index.php?oldid=20696) · [参考实现](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/refresh/skill.js#L13733)

可选费用、提交队列、同阶段[原目标可选，新目标可选]，使用五席、武器范围二。菜单按费用分别生成选项，每次只提交一种费用。选中的武器不提供射程，目标禁用不扩散至邻座。检查提交队列，未执行濒死后的结算。

apps/core/character/refresh/skill.js#L13733 reqiangxi（mobile/re_dianwei）。apps/core/noname/library/element/player.js#L12728 getEquipRange 排除选作费用的装备。

## 2551 谦逊（差异 0/16）

[材料修订 43433](https://wiki.biligame.com/msgs/index.php?oldid=43433) · [参考实现](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/standard/skill.js#L1917)

相邻使用者的出牌菜单中能否选中目标，空手时另有可取装备。只改变目标技能、手牌和牌名。顺手牵羊的无牌限制不会遮蔽技能禁选。未验证目标转移和二次指定。

apps/core/character/standard/skill.js#L1917 qianxun 的 targetEnabled 禁止 shunshou 和 lebu。

## 2628 裸衣（差异 1/4）

[材料修订 32681](https://wiki.biligame.com/msgs/index.php?oldid=32681) · [参考实现](https://github.com/libnoname/noname/blob/72aaba5314259c2a2adc0b759d38ad483c98c2d2/apps/core/character/standard/skill.js#L649)

非固定摸牌数下各分支的[摸牌张数，杀加伤，决斗加伤]，只观察直接伤害。正常两张时可放弃，摸牌数按查询结果减一。零张时仍可选加伤。零、一、三张为替换查询结果后的局部输入，不声称标准牌局均可达。未比较结束阶段开始时的失效时点。

apps/core/character/standard/skill.js#L649 luoyi 与 luoyi2。要求非固定且大于零，发动后少摸一张，非连环的杀与决斗加伤。

输入 `{"normal":0}`，预期 `[[0,0,0]]`，实际 `[[0,1,1],[0,0,0]]`。
