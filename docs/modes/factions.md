# 双将、战棋与群雄逐鹿核对清单

本页覆盖八个本地玩法。以项目基线 `01ae6de` 和本分支的测试为准，对照 `libnoname/noname` 的 `8bacf20aa4be118c50b573678a53b12bf7e34280`。下文的“对应”只指链接中能定位到的单条机制。参考项目的[国战帮助][notice]也注明了临时规则的性质。这里只静态阅读模式入口、配置和事件接口，没有执行外部程序。

## 如何复核

在仓库根目录运行以下命令。

```sh
nsh test tests/draft-view.test.ts
nsh test tests/factions.test.ts
node tools/ci.mjs code proof
```

[选将测试](../../tests/factions.test.ts#L27-L70)和[阵形测试](../../tests/factions.test.ts#L147-L183)默认取种子 42，每次选第一个候选。涉及死亡和手牌的案例在真实选将后收回起手牌，保留 162 张实体牌，再通过测试夹具给定伤害或手牌。明将的伤害案例用种子 6 避开准备阶段技能询问。测试调用本地引擎，外部差异可沿表内链接核查。Lean 校验本地状态转移与回放，未证明两套规则等价。

### 选将和可见信息

- [本地阵形](../../formal/OpenSha/Contest.lean#L55-L92)与[场景](../../standard/contest.ts#L23-L52)规定人数、队伍与基础参数。座次偏移从随机先手记作 0，按座号递增，到末座再回 0。八种玩法都先发四张，通常摸牌阶段摸两张。群雄逐鹿首回合例外。
- [发候选与选将](../../engine/contest/opening.ts#L13-L157)期间，仅当前选择者能看自己的候选。公开选将事件只记录完成选择的座号。本人可见自己选过的武将。观战信息按[座位视图](../../engine/view.ts#L53-L93)与[公开阵营信息](../../engine/contest/public.ts#L5-L33)核对，不能拿完整存档当公开日志。
- [隐私正反例](../../tests/draft-view.test.ts#L22-L77)给武将名和技能绑定自定义修正。种子 42 的暗将合战，先手选甘宁或吕蒙，另一座在选将时收到的完整视图应相等。主、副将中有甘宁且已亮将时，对应距离、攻击范围和手牌上限修正才向其他人体现。暗将公开的体力、上限和手牌张数仍可见，比较暗选时应控制这些公开量相同。

## 四种双将玩法

四种玩法均有魏二、蜀二、吴三、群一，共八座。主将候选按势力分给各座，每座两至三名。首轮正序选主将，第二轮逆序选副将。通常副将从原候选余下者中选。两将技能合并去重，初始体力与上限取两将体力上限的平均值，向下取整。没有阵亡替补。参考版本可[配置候选数][choice]、[随机定先手并按环编号][first]，还支持[变更副将][deputy]，这个接口处理的是同一玩家的换将。

| 本地玩法 | 可以对应的静态规则 | 本地差异与复核用例 |
| --- | --- | --- |
| 暗将合战 `factions` | [普通单势力配对][pair]要求同势力，[开局暗置][hidden]将主副将隐藏。 | 阵营打乱，另抽先手。未亮将前仅本人知道本座阵营和两将，技能停用。到该座回合开始便同时亮将，即使翻面跳过六阶段也亮将，且没有首亮奖。参考版本会登记暗将触发器，允许[分别明置][show]及[可选首亮、组合奖励][bonus]，还存在双势力与野心家例外。 |
| 明将 `openFactions` | [明将分支][ming]调用[全体双亮][showall]。 | 选将前队伍就按魏蜀吴群魏蜀吴吴公开。选将中其他人仍看不到选中的将，全部选完才双亮。参考版本的[离线常规配置及子模式覆盖][modes]不能单独证明菜单可直接选 `mingjiang`。 |
| 自由配将 `mixedFactions` | [配对过滤的 `separatism` 分支][pair]放宽跨势力组合。 | 主将照常按阵营选。八名主将选完，将剩余武将重新打乱，逆序每座两名候选，可同势力也可跨势力。队伍始终按主将，亮将时机同暗将。参考[模式入口的 `free`][modes]涉及是否固定牌堆，不能据此推定选将流程相同。 |
| 应变 `adaptive` | [应变牌堆入口][modes]及[具体牌的条件和效果][adaptive]含空手触发摸牌的实例。 | 沿用暗将与标准牌堆。每个回合每座独立计一次，使用或打出时耗尽剩余手牌才摸一张。参考牌堆中同样是闪，有的带空手摸牌标签，有的没有。另有杀附加目标、增伤等标签。 |

**奖惩和终局**　[死亡结算](../../engine/contest/verdict.ts#L95-L150)先公开阵亡者，再[判定胜负](../../engine/contest/verdict.ts#L19-L61)。尚未结束且来源存活时，击败敌人摸一张再加阵亡者同队仍在场的人数，包括未亮将者。误杀队友弃尽手牌和装备，保留判定区，无来源无奖。只余一队时该队全员获胜，含已阵亡者，终局击杀不再领奖。[通用判定](../../formal/OpenSha/Contest.lean#L100-L128)还定义了零支候选队伍时平局，逐次死亡通常已先在剩一队时结算。

参考的[普通敌我奖惩][death]也有按人数加一、弃手牌与装备的分支，但来源身份未知、弑君和野心家另有处理。[胜负检查][result]会区分未表明身份者与已知友军，还可进入[暴露野心及结盟][ambition]。本地队伍固定，未引入这些特殊身份或改队终局。仅凭模式文件未核实参考项目人口函数是否会把未亮将者计入某一势力。

| 检验入口 | 正例 | 反例 |
| --- | --- | --- |
| [选将与存档](../../tests/factions.test.ts#L27-L70) | 自由配将在第二轮同时出现同势力与跨势力候选。两轮结束都能按指令还原。 | 其余三种不能跨势力。任何副将候选都不能重用已选主将。 |
| [亮将顺序](../../tests/factions.test.ts#L72-L87) | [开始回合](../../engine/game.ts#L42-L78)先亮两将再处理翻面。 | 未亮时即使本人知道武将也不能用其技能。跳过时没有额外摸牌。 |
| [阵亡](../../tests/factions.test.ts#L89-L117) | 击败尚有队友的敌人多摸，误杀保留闪电。 | 无来源不摸，最后一击也不摸，己方阵亡者仍在获胜名单。 |
| [应变](../../tests/factions.test.ts#L119-L145) | 同一回合，[使用](../../engine/use.ts#L130-L138)最后一张杀和[响应](../../engine/responses.ts#L90-L103)最后一张闪可各补一张。到新回合重置。 | [触发检查](../../engine/contest/events.ts#L35-L42)排除仍有余牌、同一座该回合第二次、直接弃牌和非应变模式。 |

## 三种战棋与群雄逐鹿

六座都各有三名不重复的私有候选。第一轮正序选一将，开局后场上武将公开。三种战棋都按两队交错排座，队伍、主帅标记和格位从选将开始公开。群雄逐鹿则每座各成一队。四种玩法对仍在进行的对局采用同一[奖惩](../../engine/contest/verdict.ts#L95-L150)，存活来源击败敌人摸一张，误杀不额外弃牌，终局先于奖励。

| 本地玩法 | 可以对应的静态规则 | 本地差异与复核用例 |
| --- | --- | --- |
| 战棋 `chess` | 参考 `combat` 有[队伍与后备配置][config]、[名单分组][roster]、[行军取消返还次数][march]。 | 固定三对三，按座次行动，没有后备、主帅或随机障碍。消灭整支敌队获胜。首回合基础摸二。参考[开局标志][start]、[棋盘尺寸与落点][grid]和[行动顺序][loop]均与配置有关。三对三时参考棋盘宽八高五，本地固定五乘五。 |
| 战棋夺帅 `chessLeader` | 对照 `combat` 加 [`zhu` 开关][commander]，双方主帅体力和上限各加一。 | 先手与下一座是主帅，末两座依次可[保留或全换起手牌](../../engine/contest/events.ts#L254-L270)。无后备或副帅，主帅阵亡立即判负。参考有[存活副帅接任][succession]，另有收集武将的[君主玩法][help]，不能按英文名直接对应。 |
| 战棋接力 `chessWing` | 参考 `combat` 可从[补员名单][kills]选择[替补][replacement]，[新角色入场][spawn]默认四张。 | 第二轮逆序，各从本座余下两人中暗选一名后备。行动顺序按相对座号 0、1、2、4、3、5 循环。先用自己的后备，再按真实座号从小到大取首个存活队友的可用后备。仅剩待入场成员时仍在争胜。后备耗尽再阵亡一人，若仍有同队在场也继续。参考可配置无替补即结束，也有追加角色选项。未确认与参考 `three` 轮转等同。 |
| 群雄逐鹿 `melee` | [幻化之战][solo]也有[独存终局][last]及部分非任务击杀摸一。 | 六人单将，环形计距，按座号行动，[仅先手首回合少摸一张](../../engine/contest/events.ts#L47-L54)。无棋盘、替补或主帅，最后一人获胜。幻化之战[另选初始技能][mission]，有灵力、击杀与保护任务及[分座起手][soloDraw]。在核对范围内只确认局部重合。 |

**计距与接阵**　[本地棋盘](../../engine/contest/grid.ts#L4-L33)从 A2、E2、A3、E3、A4、E4 开始。[距离](../../engine/rules.ts#L82-L107)以横纵格数之和为基础，再算装备与规则修正。[行军](../../engine/contest/events.ts#L334-L349)每回合可走一次，一至两步，允许转弯，不得穿人、跨行或原地结束。取消可重选。参考[帮助][help]另提及远距离限制、机关与击退，未把这些规则套用到本地。

[接阵](../../engine/contest/verdict.ts#L154-L182)等到普通回合交界。旧角色阵亡后不能替新人响应，等待期间公开剩余后备人数和是否待入场，各座只看自己的后备姓名。新角色满体力、摸四张，回该座初始格。若被占，选距离最近的空格，同距离先按行再按列。参考[入场位置][spawn]在没有指定格时可随机取空格，具体入场时机仍需核对。

**奖励口径**　参考[帮助][help]写击败敌人摸一，友军无惩罚。实际[死亡分支][kills]的 `combat` 读取 `reward` 和 `punish`，两项[未设置时][config]分别写入三张和无惩罚，`three` 另有摸两张分支。核对具体对局还需确认子模式和已保存配置。

| 检验入口 | 正例 | 反例 |
| --- | --- | --- |
| [阵形与换牌](../../tests/factions.test.ts#L147-L183) | 夺帅末两座一人全换、一人保留。接力后备身份仅自己可见。 | 全换时不会抽回刚交出的四张。群雄逐鹿没有行军指令。 |
| [行军](../../tests/factions.test.ts#L185-L196)与[阻挡](../../tests/contest.test.ts#L236-L248) | A2 可经两步到 B1，放弃再选仍能走。 | 落点确认后不能再走。相邻出口全被占时无法移动。 |
| [夺帅](../../tests/factions.test.ts#L198-L213) | 敌帅阵亡时两翼仍活也结束，己方已阵亡队员分享胜利。 | 同座在普通战棋阵亡只摸一，不结算整局。 |
| [替补](../../tests/factions.test.ts#L215-L241)与[消灭](../../tests/factions.test.ts#L243-L277) | E4 被占，E3 有人，D4 与 E5 等距时先用 D4。三个敌人都在等接阵仍继续，行军评分经过 JSON 往返不变，机器人倾向放弃。 | 普通战棋或接力要等敌方全部阵亡且无待入场成员才结束。群雄逐鹿击败首人摸一，击败最后一人不再摸。 |

[notice]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/guozhan/src/help/App.vue#L2-L21
[modes]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/guozhan/src/main.js#L184-L246
[first]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/guozhan/src/main.js#L298-L345
[ming]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/guozhan/src/main.js#L364-L376
[choice]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/guozhan/src/patch/content.js#L74-L94
[hidden]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/guozhan/src/patch/content.js#L193-L224
[pair]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/guozhan/src/patch/content.js#L399-L445
[ambition]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/guozhan/src/patch/content.js#L935-L1115
[deputy]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/guozhan/src/patch/content.js#L1453-L1492
[death]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/guozhan/src/patch/player.js#L336-L411
[show]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/guozhan/src/patch/player.js#L640-L652
[bonus]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/guozhan/src/patch/player.js#L775-L816
[showall]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/guozhan/src/patch/game.js#L395-L402
[result]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/guozhan/src/patch/game.js#L407-L523
[adaptive]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/guozhan/src/info/pile.js#L385-L453
[start]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/chess.js#L13-L35
[grid]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/chess.js#L176-L284
[commander]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/chess.js#L388-L417
[loop]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/chess.js#L475-L488
[succession]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/chess.js#L844-L878
[kills]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/chess.js#L886-L960
[replacement]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/chess.js#L1206-L1268
[spawn]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/chess.js#L1548-L1619
[config]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/chess.js#L4118-L4144
[roster]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/chess.js#L4406-L4463
[march]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/chess.js#L5635-L5664
[help]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/chess.js#L6512-L6514
[solo]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/brawl.js#L395-L399
[soloDraw]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/brawl.js#L985-L1004
[last]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/brawl.js#L1016-L1057
[mission]: https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/brawl.js#L1085-L1168
