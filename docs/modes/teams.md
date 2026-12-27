# 13 个对决与军阵玩法核对

本页以 OpenSha `01ae6de` 为起点，包含本分支的剑阁阵型修正。外部对照固定到 [libnoname/noname `8bacf20aa4be118c50b573678a53b12bf7e34280`](https://github.com/libnoname/noname/tree/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode)。只静态查看了 `single.js` 和 `versus.js`。下列分支名说明可比较的机制，不能据此推断整局等价、联机行为或其他包里的规则。

## 怎么读本地配置

- **相对座次**从随机先手记为 0，顺桌依次增加。A、B、C、D 是各队。座次和行动次序分开记录。默认从 0 顺桌行动，跳过已阵亡且未接阵的席位。[模板](../../formal/OpenSha/Contest.lean#L63-L83)与[落座](../../engine/contest/opening.ts#L13-L47)一起决定起座、队伍和主帅。
- **选将**默认使用 25 将名册。每席从互不重叠的 3 人中选 1 人，依次顺桌选择。标为「折返」时，首轮结束后从末座倒序各选 1 名候补。开局发牌每席 4 张，摸牌阶段基础值为 2。「首摸 1」仅影响全局第一个回合的基础摸牌数，不减少起手牌。[选将与争选](../../engine/contest/opening.ts#L53-L91) · [定将与发牌](../../engine/contest/opening.ts#L93-L157) · [首摸](../../engine/contest/events.ts#L47-L54)
- **信息**这 13 种玩法的阵营和主帅位置在选将时已知。当前选择者能看到候选项，其他席位看不到候选和操作。完成选将前，旁人也看不到已选主副将。定将后公开在场武将，手牌仍只公开张数。候补名单仅本人可见，队友也只能看到人数和是否待接阵。[座位视图](../../engine/view.ts#L53-L82) · [候补视图](../../engine/contest/public.ts#L5-L31)
- **接阵和奖惩**有后备时先扣本席队列，再查未阵亡队友的队列，按绝对座号取第一个非空队列。旧角色先退场，待普通回合推进时新将以满体力入场并摸 4 张。主帅或整队胜负先结算，若已终局则跳过常规击杀奖励。竞渡的遗宝分配另在判胜前执行。文中「弃光」指弃掉手牌和装备，胜方已阵亡成员同获胜。[阵营判定](../../engine/contest/verdict.ts#L19-L65) · [阵亡处理](../../engine/contest/verdict.ts#L94-L150) · [接阵与轮次](../../engine/contest/verdict.ts#L152-L181)

## 本地行为与边界例

[开局矩阵测试](../../tests/teams.test.ts#L44-L85)逐项核对选将请求顺序、候选数、旁观权限、阵营、起手牌和首摸。各行的链接给出额外正反例。

| 玩法 | 座次、选将和起手例外 | 奖励、接阵与终局 | 可复现边界 |
| --- | --- | --- | --- |
| 单挑 `duel` | AB，首摸 1 | 无候补，对手阵亡即胜 | [受伤继续，死亡终局](../../tests/teams.test.ts#L138-L155) |
| 车轮战 `relay` | AB，各有 3 名私有候选，另争 6 名共享候选。先手起手 3，后手 4 | 各从所得 6 人中预排 1 名首发和 2 名后备，第三名阵亡即负 | [待接阵保密，后备耗尽](../../tests/teams.test.ts#L157-L174) · [旧角色不再响应](../../tests/contest.test.ts#L134-L150) |
| 双将决 `tandem` | AB，争选同车轮战，再各选主副将。后手起手 5，体力上限为 3 可整手换一次 | 主将决定性别和势力，合并技能去重，体力上限取两将均值向下取整。无候补，击败对手取胜 | [争选和技能](../../tests/contest.test.ts#L61-L84) · [3 与 4 体力的换牌差异](../../tests/teams.test.ts#L138-L155) |
| 烽火 `surge` | AB，各 6 选 1，体力和上限均为 10 | 全桌累计伤害达 3、8 时双方择技并各摸 2 张。无候补，第 21 轮起久战耗血，对手阵亡即胜 | [跨过阈值、重选与失去体力](../../tests/teams.test.ts#L176-L198) · [久战](../../tests/contest.test.ts#L408-L421) |
| 擂台 `streak` | AB，首摸 1，另随机预分每席 9 名后备 | 首发和后备共 10 人，最后一人阵亡即负。接阵重置双方久战计时 | [后备顺序、空队列](../../tests/teams.test.ts#L157-L174) · [接阵重置](../../tests/contest.test.ts#L414-L421) |
| 双人排位 `pairs` | ABBA，首摸 1，末座起手 5 | 无候补，阵亡者的在场队友可摸 1 张或放弃。清空对方取胜 | [补牌、取消和第二次阵亡](../../tests/teams.test.ts#L200-L209) |
| 双人替补 `reserves` | ABBA，折返，首摸 1 | 每队共 2 名候补。能接阵时，杀敌摸 3，杀友弃光。无法接阵即负 | [本席、队友、用尽](../../tests/contest.test.ts#L152-L176) · [误杀](../../tests/teams.test.ts#L211-L228) |
| 三人接力 `squads` | AABBBA，折返，首摸 1 | 每队共 3 名候补。击杀奖惩同双人替补，无人接阵即负，即使仍有两名队友在场 | [有后备得奖，无后备立即终局](../../tests/teams.test.ts#L211-L228) |
| 三军 `command` | AABBBA，0、3 为主帅，行动顺序为 0、2、4、1、5、3 | 两帅体力上限各加 1。击杀非主帅摸 2，含误杀。无候补，斩帅即胜 | [误杀、斩帅](../../tests/teams.test.ts#L230-L252) · [轮转与跳过](../../tests/teams.test.ts#L307-L317) |
| 四人夺帅 `banner` | ABBABAAB，0、4 为主帅，各加 1 体力上限。末座起手 5，6、7 依次可整手换一次 | 杀敌方非主帅摸 2 加人数补偿。仅主帅误杀队友须弃光。无候补，斩帅即胜 | [主帅与部属](../../tests/teams.test.ts#L230-L252) · [保留、置换与人数差](../../tests/teams.test.ts#L254-L267) |
| 官渡 `crossing` | ABBABAAB，0、4 为主帅，各加 1 体力上限。全员起手 4 | 杀敌方非主帅取得其手牌，任何人误杀队友均弃光。无候补，斩帅即胜 | [收牌、误杀与斩帅](../../tests/teams.test.ts#L230-L252) |
| 剑阁 `fort` | ABBBBAAA，0、4 各有 2 点护甲，行动顺序为 0、1、7、2、6、3、5、4 | 无主帅、候补或击杀补牌。失去机关位仍继续，清空敌队取胜 | [八种起座、坏阵型、双向终局](../../tests/teams.test.ts#L87-L136) |
| 四方竞渡 `race` | ABCDABCD，各队随机一席得 1 宝，首座再得 1 宝，共 5 宝 | 无候补。每次实际伤害至多夺敌 1 宝，杀敌收余宝。轮初全队至少 4 宝或消灭所有敌队即胜 | [友伤、一次多点伤害、跨轮胜利](../../tests/teams.test.ts#L269-L289) · [遗宝与误杀](../../tests/teams.test.ts#L291-L305) |

### 容易混淆的数值

- 车轮战与双将决先由后手挑 1 名，再由先手、后手、先手依次挑 2、2、1 名。每项选择分别提交。共享候选也只有当前决策者能在 `candidates` 里查看。双将决在[标准牌堆](../../standard/contest.ts#L42-L57)上去掉木牛流马、闪电、梅花藤甲和方片 Q 无懈可击，共保留 157 张。
- 烽火每次准备阶段多摸 1 张，杀的基础次数加 1。全局再随机取一项加成，分别是结束阶段全员各摸 1、每回合每名来源首次非传导杀伤害加 1、回合外失去手牌或装备最多补 2 次、准备阶段再取基本牌与锦囊牌各一张。奖励从 14 项本地技能中排除已有技能后抽 3 项，每人整局可重选一次。[阶段加成](../../engine/contest/events.ts#L42-L45) · [准备与结束](../../engine/contest/events.ts#L72-L105) · [杀伤害](../../engine/damage.ts#L80-L87) · [失牌](../../engine/zones.ts#L105-L120) · [奖励](../../engine/contest/events.ts#L293-L306)
- 烽火、擂台在结束阶段分别按 20、12 轮宽限期计算。当前轮减最近接阵轮再减宽限期，差值限制在 0 至 3，按结果失去体力。初始接阵轮为 0。[久战公式](../../formal/OpenSha/Contest.lean#L149-L155)
- 四人夺帅的人数补偿为击杀前敌方人数减己方人数，最低为 0。若己方 2 人、对方 4 人，击杀敌方非主帅共摸 4 张。[补牌公式](../../formal/OpenSha/Contest.lean#L139-L145)
- 竞渡从敌人处每获 1 宝，本队存活者各摸 1 张。无来源死亡时，遗宝给唯一持宝最多的未阵亡角色。误杀时，双方的宝都交给唯一持宝最多的敌人。如最高数并列，本地从所有合格接收者中随机取一人收下整批。[宝物转移](../../engine/contest/verdict.ts#L67-L92)

## 固定版本的对照点与待复核差异

链接中的 `single`、`versus` 分别指固定版本的两个模式文件。每条均标出具体分支。涉及配置开关的结果只适用于该分支和开关状态。

### 两席对局

1. **单挑 · `duel`**　接近 `single.dianjiang` 的一局决胜。[先后手及选将](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/single.js#L729-L818)允许本机选顺序、调整单将或双将，[起手](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/single.js#L631-L654)各 4，[死亡判定](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/single.js#L1768-L1777)走存活检查。本地固定单将、随机先手、3 选 1。联机 `versus.1v1` 另有[首摸调整](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L417-L434)及[候选和替补数量设置](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L3877-L3927)，不能只凭「1v1」归并。
2. **车轮战 · `relay`**　与 `single.normal` 的[私有与共享候选](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/single.js#L997-L1034)、[争选](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/single.js#L1067-L1148)以及[普通起手张数](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/single.js#L638-L645)相近。外部先[确定首发](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/single.js#L1180-L1188)，[阵亡时再选人](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/single.js#L1769-L1817)，剩余选择池不超过 3 时检查结果，另有特定技能改变摸牌数。本地开局就确定完整三人次序，替补按队列接阵。专用牌池和技能例外尚需另核。
3. **双将决 · `tandem`**　参照 `single.changban` 的[选将与牌堆](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/single.js#L557-L575)、[起手](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/single.js#L645-L652)、[换牌](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/single.js#L2249-L2272)及[双将说明](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/single.js#L2734)。移除条件和均值取整吻合。外部换牌检查上限不超过 3，本地恰为 3，本地名册的最低组合上限即 3。专用武将表、牌面变更和联机换牌设置未纳入等价判断。
4. **烽火 · `surge`**　`single.wuxianhuoli` 有[专用牌池](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/single.js#L576-L591)、[六名候选及随机加成](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/single.js#L831-L855)、[体力设置](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/single.js#L907-L927)、[固定及随机效果](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/single.js#L2276-L2369)和[择技后摸两张](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/single.js#L2532-L2548)。[任务进度](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/single.js#L2371-L2407)按有来源的伤害事件推进，先达 3 后清零，再达 5。本地[累计总量](../../engine/contest/events.ts#L146-L158)保留溢出，包含无来源伤害。例如累计从 2 到 4，再到 8，本地已发两次奖励，按清零算法第二阶段仅积累 4。外部[重选](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/single.js#L2565-L2645)从技能库抽候选。本地技能池、久战阈值及多张牌同时失去时的补牌次数需分开比较。
5. **擂台 · `streak`**　`versus.endless` 的[人数](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L142-L147)、[首摸与先手](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L464-L469)、[选将](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L1563-L1604)和[剩余名单](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L1689-L1701)能说明两席开局及剩余角色池。此处初始候选为 6。已查接口不足以确认每席固定 9 名后备、连续 12 轮后耗血或完全一致的终局条件。本地将这些视为独立参数。

### 合作、接力与主帅战

6. **双人排位 · `pairs`**　`versus.two` 关闭替补时，[落座](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L1256-L1270)会把先手调整到下一席为敌方的位置，[候选](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L1388-L1406)默认从 7 人中选，可代选队友。[末座第 5 张](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L453-L463)受开关控制，[同伴阵亡补 1](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L8502-L8516)可拒绝。联机 `2v2` 还会显示[队友的候选](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L3571-L3619)。本地末座固定 5 张，私有候选不会共享。
7. **双人替补 · `reserves`**　对应 `versus.two` 开启 [`replace_character_two`](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L1394-L1406) 后的[奖惩](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L8470-L8502)和[先本席再队友](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L8660-L8688)。外部[阵亡事件内的接阵](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L8139-L8180)会处理退出中的事件。本地始终等到普通回合推进。联机 `2v2` 在[替补分支](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L8584-L8600)未给出相同处理，不能沿用单机结论。
8. **三人接力 · `squads`**　可比较联机 `versus.3v3`。外部[交替落座、各选 2 人](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L3325-L3376)是 ABABAB、5 选 2，[同队名单](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L3392-L3409)动态形成替补池。[阵亡时](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L8560-L8584)无后备即负，[接阵](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L8195-L8256)有选择和随机路径。[该死后奖励入口](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L8393-L8399)直接返回。本地采用 AABBBA、3 选 2 和固定队列，另设与双人替补相同的奖惩。联机末座可选的[额外起手牌](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L422-L434)也有差异。
9. **三军 · `command`**　对照单机 `versus.three` 的[团队选将、主帅和体力例外](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L2059-L2165)、[主帅先动](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L504-L517)、[两翼连动](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L4137-L4147)、[选择行动者](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L4181-L4217)、[非帅阵亡摸 2](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L8521-L8532)及[斩帅终局](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L8755-L8769)。本地轮转固定，双方主帅均加 1，没有临场点选行动者或特殊体力豁免。
10. **四人夺帅 · `banner`**　`versus.four` 允许[多种阵型与主帅位置](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L294-L339)，[选将](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L1947-L2005)含本机和自动选择路径。末座起手 5、后两座置换可对照[联机](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L438-L446)和[单机](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L470-L481)分支。击杀奖惩与[人数差计算](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L8443-L8469)相近。本地固定一种阵型和两个主帅偏移，后两座分别作出保留或整手置换的决定。
11. **官渡 · `crossing`**　`versus.guandu` 的[阵型](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L264-L293)可变，[主帅、分阵营候选和战场事件](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L2947-L3104)另设专用流程。[起手 4](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L449-L452)、[误杀处罚](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L8443-L8455)及[斩帅或收手牌](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L8630-L8639)与本地有可比之处。本地沿用四人夺帅的固定队伍和帅位，使用通用名册，无战场事件。

### 机关和宝物

12. **剑阁 · `fort`**　`versus.jiange` 的[两军座次](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L362-L388)区分机关、统领和普通角色，[候选池](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L904-L928)按角色类型变化。按[魏机关先动](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L493-L503)换算，双方机关是相对座位 0、1。[推进次序](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L4338-L4377)与[清空敌方取胜](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L8748-L8754)是本页的对照重点。本地保留 0、4 各 2 点护甲的规则，角色采用通用名册，无专属机关技能。
13. **四方竞渡 · `race`**　对照 `versus.siguo`。外部[随机排布四势力](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L347-L361)，[按势力选将](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L959-L1012)，[初始宝物](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L1214-L1226)、[转移和摸牌](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L8346-L8378)及[轮初计分](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L6107-L6128)与本地相近。[伤害触发条件](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L6100-L6106)只在该处检查目标持宝，和[说明](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L8911)的敌方限定需要进一步核实。本地明确排除友伤。外部[无来源死亡及误杀](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/mode/versus.js#L8692-L8747)在并列时逐宝随机，本地整批给一人。外部还有专用牌和角色效果，本地固定相对队伍和通用名册。

## 剑阁修正与复跑

旧阵型 `ABBAABBA` 在 0、4 同时给 A 队护甲，完整一轮的阵营顺序是 `ABABBABA`。修正为 `ABBBBAAA` 后，保留原行动顺序 `0 1 7 2 6 3 5 4`，完整一轮依次为 `ABABABAB`。[Lean 模板约束](../../formal/OpenSha/Contest.lean#L34-L49)检查满员轮转和两个护甲席位分属两队。[护甲实际发放](../../engine/contest/opening.ts#L140-L150)由本地测试核对，减员后跳过空席，仍可能由同一阵营连续行动。

**旧剑阁存档须在原版本复盘。** v3 的[规则签名](../../engine/ruleset/pack.ts#L271-L297)包含竞技计划，阵型变更后[读档校验](../../engine/match.ts#L116-L128)会拒绝旧签名。用 `01ae6de` 的剑阁种子 41 依次交给机器人提交 12 步并编码，用修正版读取该档会得到 `Different rule pack`。同版本保存和恢复应得到相同局面。

在仓库根目录分别运行以下命令。第一条只运行本页新增的用例，第二条同时验证完整测试集、Lean 导出及回放。

```sh
nsh test tests/teams.test.ts --jobs 1
node tools/ci.mjs code proof
```

- [八种起座](../../tests/teams.test.ts#L87-L107)按绝对先手 0 到 7 依次用种子 `2000, 0, 100, 400, 700, 1100, 1400, 1700`，逐席提交结束回合，核对护甲吸收、行动者和第二轮首座。
- [损坏局面](../../tests/teams.test.ts#L109-L120)与[篡改回放](../../tools/verify-contests.mjs#L72-L81)分别走宿主和独立 Lean 检查器。旧阵型与交换前两名后续行动者都必须被拒绝。
- [受控局面](../../tests/teams.test.ts#L14-L42)从正常选将进入，清空手牌及武将技能以隔离伤害和奖惩。指定效果从选择命令提交。该类测试验证边界行为，完整对局回放另由 `proof` 生成。
