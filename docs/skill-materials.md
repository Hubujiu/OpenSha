# 武将技能材料库

## 当前实测状态

2026-12-28 核对了用户指定的 [武将图鉴](https://wiki.biligame.com/msgs/武将图鉴) 与 [技能图鉴](https://wiki.biligame.com/msgs/技能图鉴)。武将图鉴显示 770 个武将页面，技能图鉴显示 1769 个技能页面；经典、界限、国战、1V1 筛选相互重叠，不能相加。图鉴是动态查询页，初始 HTML 中的“结果 0 个”不代表没有武将。

已按分页接口完整取得并解析 771 个武将分类页，保留 703 页材料，其中 697 个武将和 6 个资料页，按包排除 68 页，未决 0 个。旧快照纳入的 698 页中，[其他角色](https://wiki.biligame.com/msgs/index.php?oldid=41474)明确是工具页，现单列为资料页，其技能和历史版本全部保留。图鉴修订 43539 的显示计数比分类少一页。[历史表](https://github.com/Hubujiu/OpenSha/blob/edf693c9cc7ee519720523c818842034c5b2596a/docs/tasks/hero-voices/roster.csv) 共 1,010 个版本，按页面 ID 去重后与本次 771 页集合完全相同。表中只有[吕虔](https://wiki.biligame.com/msgs/index.php?oldid=41569)标注为图鉴未列出的分类增补。保留这名武将。历史表仅作为页面身份对账，不能替代技能规则来源。

`node tools/skill-materials/roster.mjs --history` 可在带有保全历史的工作树重算原表与页面 ID 集合指纹。常规 CI 使用已记录的指纹核对实收页面、唯一性以及增补项。

同一命令还核对保全历史中的 45 份工单表。`legacy-versions.json` 的每行依次是版本键、武将页修订、模式和具名工单列表。具名工单仅保留技能页 ID、技能名和类别。1,010 个模式记录中，936 个归纳入武将，6 个归资料页，68 个归排除范围。校验器按武将、模式和技能页 ID 核对 1,967 条保留范围内的具名工单，并分别列出现行规则、未采页、16 个语音事件和 1 个只见历史规则的版本。工单之外的现行规则仍保留，使用 `node tools/skill-materials/roster.mjs --details` 可查看额外规则的完整身份。

[尽瘁修订 43324](https://wiki.biligame.com/msgs/index.php?oldid=43324)把第一种巅峰形式命名为「巅峰1」。只有该修订与规则指纹匹配时才能与旧表「巅峰」核对。[毛玠迎奉修订 10946](https://wiki.biligame.com/msgs/index.php?oldid=10946)只含测试服版本，原工单列为技能待核，不补造现行规则。旧表另有 7 项模式未给出任何技能名，包括马良国战、士燮和陶谦巅峰，以及四个势力资料页。这些缺口单列，不计作技能。

排除范围在 `legacy-exclusions.json` 中仅保留版本键、属主页修订、模式和技能页 ID，便于回查 68 个排除模式的 170 个工单。每个工单必须对应排除属主，采集途中尚未取得的页号另列。[荡魔 5229@32252](https://wiki.biligame.com/msgs/index.php?oldid=32252) 同时含排除页 15317 的现行模板与纳入页 1651 的三份历史模板。校验器固定混合页源码摘要与三份历史规则的身份及指纹。该页只计一次，归入含保留规则的页面。

`roster.mjs --details` 的 `modes.details.rows` 逐项追踪全部 1,010 个旧模式。`extraModes` 另列 30 个 1V1 模式和 2 个国战模式，共 42 个 1V1 现行规则、2 个国战现行规则及 1 个国战历史规则。包括资料页「其他角色」名下的国战衍生技[勇决 2370@41208](https://wiki.biligame.com/msgs/index.php?oldid=41208)。附属规则、独立材料、全部衍生版本分别按材料 ID 列出，衍生类别可与其余类别重叠。

7 个无具名工单模式中，[马良 3198@43521](https://wiki.biligame.com/msgs/index.php?oldid=43521) 的国战权限未开放，未见对应技能版本。士燮巅峰只找到[避乱](https://wiki.biligame.com/msgs/index.php?oldid=41396)和[礼下](https://wiki.biligame.com/msgs/index.php?oldid=41394)的测试服历史模板，陶谦巅峰只找到[义襄](https://wiki.biligame.com/msgs/index.php?oldid=43228)和[揖让](https://wiki.biligame.com/msgs/index.php?oldid=41403)的测试服历史模板。另四项分别为[魏](https://wiki.biligame.com/msgs/index.php?oldid=39992)、[蜀](https://wiki.biligame.com/msgs/index.php?oldid=40000)、[吴](https://wiki.biligame.com/msgs/index.php?oldid=40001)、[群](https://wiki.biligame.com/msgs/index.php?oldid=40553)的国战资料页。以上均不补造现行技能。

本次已采集并解析主名字空间全部 1,769 个技能页，未采页为 0。其中 1,577 页对应已知武将或资料页，6 页有规则但属主未关联，169 页仅对应排除范围内的武将，另有 1 页索引和 16 页只有击杀或亮将台词。分类元数据的 1,771 页已对账，主名字空间之外的两页另列于下。本次采集间隔为 20 分钟。

2026-12-29 03:00:09 UTC 补查分类 995，元数据仍为 1,771 页。另查非主名字空间得到 [187 模板:技能/武将](https://wiki.biligame.com/msgs/?curid=187) 和 [13968 模板:技能/武将/文档](https://wiki.biligame.com/msgs/?curid=13968)，均属名字空间 10。这两页与主名字空间实收的 1,769 页之和恰为 1,771。模板不进入技能版本分母，原始分类计数、目录计数及完整性标志全部保留。补查同时复核了两个未关联署名和「起·许劭」的缺页状态，窥目仍为首次修订 37845，无可回退的上一版。`source-scope.json` 保留补查元数据，可用 `node tools/skill-materials/supplement.mjs /path/to/private-supplement` 离线复算。

2026-12-29 03:20:15 UTC 依据站点返回的名字空间表复查全部 32 个非主页面名字空间。文件和分类按独立计数，均为零。仅找到上述两个模板，修订分别为 [40441](https://wiki.biligame.com/msgs/index.php?oldid=40441) 和 [32968](https://wiki.biligame.com/msgs/index.php?oldid=32968)。同批复查了两个署名、常见变体和相关角色页，未发现重定向。[起许劭公开日志](https://wiki.biligame.com/msgs/index.php?title=特殊:日志&page=起许劭)显示武将页于 2025-09-02 创建，于 2026-01-20 删除。删除记录只能说明页面历史，不能据此创建武将或决定技能归属。对「窥目」检索到四个页面，记录命中标题及原始页修订，未从检索结果推断规则。

2026-12-29 03:40:23 UTC 查到[极略神司马公开日志](https://wiki.biligame.com/msgs/index.php?title=特殊:日志&page=极略神司马)有 2024-09-14 的删除记录。复取六个未关联技能页面，按署名、修订、规则指纹重新核对全部八个版本，与主采集一致。上批检索「窥目」的四个命中中，[技能图鉴](https://wiki.biligame.com/msgs/index.php?oldid=28490)、[台词查询工具](https://wiki.biligame.com/msgs/index.php?oldid=23589)及[疑蒋干](https://wiki.biligame.com/msgs/index.php?oldid=37840)的原文均未直接提及技能名，仅技能页本身有字面匹配。

697 位纳入范围内的武将已有直接技能。`skills.json` 保留 2,640 个版本，其中 9 个为有主技能引用证据的附属规则，26 个来自资料页。另有 `unlinked.json` 中的 8 个独立版本。合计 2,648 个版本，其中现行 2,005 个、历史 643 个。2,647 个已有逐项校验过的候选选择，另 1 个版本[窥目](https://wiki.biligame.com/msgs/index.php?oldid=37845)的描述为「未知」。231 个版本按[技能模板修订 40441](https://wiki.biligame.com/msgs/index.php?oldid=40441)继承缺省字段。只有模板声明的短标记 `国` 和 `1V1` 可分别继承同一模板内的经典描述和类型。显式内容优先，校验器核对武将、技能、序号、衍生标志、版本历史、页面修订和字段内容。可用 `node tools/skill-materials/modes.mjs <模板原文文件>` 核对模板摘要与字段逻辑。

[拜印](https://wiki.biligame.com/msgs/index.php?oldid=28109)、[忍戒](https://wiki.biligame.com/msgs/index.php?oldid=27768)、[连破](https://wiki.biligame.com/msgs/index.php?oldid=27772)、[极略](https://wiki.biligame.com/msgs/index.php?oldid=28107)的署名为「极略神司马」，[盈门](https://wiki.biligame.com/msgs/index.php?oldid=33066)和[评鉴](https://wiki.biligame.com/msgs/index.php?oldid=33067)的署名为「起许劭」。查询两处署名均未找到武将页或重定向。按原署名保留规则及历史，固定来源修订、整页摘要和逐版本规则指纹。「拜印」两个版本的规则相同，分析复用同一份凭证。「极略」两个版本的规则不同，现行文中的次数公式有疑义，未擅自订正。独立材料不构造武将 ID，不计入已有技能武将数，不提供游戏准入。清单按页保留 `owner-unlinked` 警示，单列 `unlinkedCapabilityCounts`，分析校验器复核所有版本和未关联子集。

每个技能页在已关联规则页、未关联规则页、仅含排除武将的页面、附属页面和解析缺口之间只能归入一类。附属页面按修订逐个登记，发生变化时重新核验。这些页面不产生技能或模型请求。妙语修订 38827 的两个安弱历史模板把历史标识同时写入了模式栏，按明确的经典字段读取规则，分别保留爆料版和 I 版的来源标识。

[暝眩修订 41390](https://wiki.biligame.com/msgs/index.php?oldid=41390) 同页的两个测试服历史版本仍署名杨婉。[杨婉修订 8210](https://wiki.biligame.com/msgs/index.php?oldid=8210) 明确重定向到[谋杨婉修订 41388](https://wiki.biligame.com/msgs/index.php?oldid=41388)。仅在三个页面身份、两个历史标签和模板次序全部匹配时使用该归属，并在历史条目保留旧名和原重定向修订。

[神愤修订 43372](https://wiki.biligame.com/msgs/index.php?oldid=43372)包含 5 个模板。第 2 和第 3 个模板的模式、历史名称和所有字段一致，保留两个 `sourceSlots` 位置和同一个版本身份。其他三个模板即使规则指纹相同，也各自保留版本。清单的 `versionCoverage` 分模式列出现行、历史版本，并单列重复来源次数。遇到未经核验的重复身份时整页报错。

[淑慎修订 33210](https://wiki.biligame.com/msgs/index.php?oldid=33210) 的第 2 和第 3 个武将技能模板都标注「2019年新国标版」国战。前者还有一次失去多张牌的触发条件，并限制受益人的势力。后者仅在回复后触发，受益人是其他角色。保留同一历史标签，按来源模板位置区分，成对核验原文摘要。其他身份冲突仍拒绝写入。

[六经](https://wiki.biligame.com/msgs/index.php?oldid=20348)和[命运签](https://wiki.biligame.com/msgs/index.php?oldid=43298)的模板把标记名填在属主栏。分别核对[承业](https://wiki.biligame.com/msgs/index.php?oldid=20346)和[天算](https://wiki.biligame.com/msgs/index.php?oldid=43304)的直接引用、标记页、武将修订与规则指纹后，以 `ownerType: linked` 单独登记。[五灵](https://wiki.biligame.com/msgs/index.php?oldid=40282)直接引用[“五灵”标记](https://wiki.biligame.com/msgs/index.php?oldid=25661)，标记页本身即引用目标。该页的经典、测试服原版和测试服 2 版必须全部存在，三份指纹分别校验。[亿金](https://wiki.biligame.com/msgs/index.php?oldid=37595)经[“金”](https://wiki.biligame.com/msgs/index.php?oldid=12234)引用[金](https://wiki.biligame.com/msgs/index.php?oldid=21495)，[兽法](https://wiki.biligame.com/msgs/index.php?oldid=43156)直接引用[野兽](https://wiki.biligame.com/msgs/index.php?oldid=26495)。两者均校验经典与测试服原版，禁止跨武将替代来源。附属规则保留原始署名，不能代替武将的直接技能记录。以“伤害类锦囊牌”限定牌类时只标记分类要求，另有伤害动作时再独立抽取伤害要求。

[雄乱修订 20865](https://wiki.biligame.com/msgs/index.php?oldid=20865)涉及废除判定区、废除装备区、对指定目标解除距离与次数限制以及禁止使用或打出手牌。四种要求分别记录。单独出现“判定区”或“判定阶段”不推断执行判定。[行图修订 29424](https://wiki.biligame.com/msgs/index.php?oldid=29424)和[先辅修订 26231](https://wiki.biligame.com/msgs/index.php?oldid=26231)均标明锁定技，已纳入非锁定技失效期间的保留列表。对应回归测试覆盖同武将的普通技被禁用、锁定技仍有效和完全失效。

[妄专修订 30082](https://wiki.biligame.com/msgs/index.php?oldid=30082)把伤害是否有对应实体牌作为条件，允许摸牌并令当前回合角色的非锁定技失效。非锁定技属于受影响的技能范围。匹配规则分别保留当前回合角色、无实体牌和技能失效的分句证据，另有明确的锁定技声明时可以同时命中两种范围。

候选增加登场、强制结束回合、再结算、势力规模、传导伤害和手牌总量等证据。解析器保留改动文字并排除旧文及单独的重做标志。翩仪 1V1 的修订 35806 需要登场时机、对手回合条件、角色关系和中断回合动作。旧词表漏掉最后一项时输出未通过校验。新词表根据改变的候选与证据位置重算输入标识，独立检查每一项。当前无模型标注的 `unmapped` 项。候选仍待语义审查，不能据此推断引擎已覆盖这些能力。

`content/skill-materials/manifest.json` 保留采集进度与缺口，状态为 `incomplete`。续采命令为 `node tools/skill-materials/import.mjs --checkpoint ../bwiki-checkpoint --interval-ms 1200000 --output ../bwiki-attempt`。每次请求间隔以毫秒为单位。断点目录只供同次采集使用，含原始文本，保存在仓库外。只有成功的查询可被复用。

`source-scope.json` 是已观察到的分类范围，`curated-examples.json` 是五组独立的机制摘要，均有精确技能来源修订。它们用于解释需求，不计入全量导入数。它们也没有获得游戏运行时准入。下一次在来源可访问的环境运行导入器，或者提供合法获取的 MediaWiki 导出档案，才能形成完整快照。

旧表中保留范围的 1,967 项具名工单与 1,950 个现行规则身份、16 份语音和 1 条仅见历史版本的工单相符。170 个排除范围的工单全部按属主和页面核对，包含 169 个只对应排除武将的页面及一个混合页。已保留的 2,648 个版本中包含 180 个衍生版本。41 份分析带有人工复核标记。模型未标记未映射操作的版本仍有运行时缺口，不据此批准技能。

## 已装载技能的来源核查

本次材料能定位 79 位已装载武将的全部 133 个初始技能。使用 `node tools/skill-materials/roster.mjs --details` 查看每个装载键对应的武将、技能页、修订、类别和规则指纹。校验拒绝跨属主、仅历史版、仅派生、来源不明、重用同一材料或保留类别漂移。经典现行版包括 103 个一般技、3 个仅有主公技标签的技能、19 个仅有锁定技标签的技能、1 个主公兼锁定技、1 个转换技、4 个觉醒技和 2 个限定技。共 24 个技能在非锁定技受压制时保留。下表列出最后补齐的六页。修订、类别和当前规则范围可以对照，单凭这些对应关系不能确认任意局面下两者语义相同。

| 武将和技能 | 修订 | 经典分类 | 对应规则与影响 |
| --- | --- | --- | --- |
| 钟会 · 自立 | [265@23274](https://wiki.biligame.com/msgs/index.php?oldid=23274) | 觉醒技 | 1000004 按附牌数进入觉醒。补入保留清单，受压制时保留自立，排异仍单独按派生技能处理。 |
| 糜竺 · 资援 | [2772@21577](https://wiki.biligame.com/msgs/index.php?oldid=21577) | 一般技 | 1100001 限出牌阶段一次，检查点数和为 13、其他接收者和回复。 |
| 谋郭攸之 · 忠纯 | [17498@40677](https://wiki.biligame.com/msgs/index.php?oldid=40677) | 一般技 | 1100007 取回本回合由该角色弃置且仍在弃牌堆的牌，接收者另行决定是否使用。 |
| 界周仓 · 忠勇 | [4835@38853](https://wiki.biligame.com/msgs/index.php?oldid=38853) | 一般技 | 700003 按整次用牌及应答分配牌，记录本回合禁用所得牌、阶段额度和下一张杀的加成。 |
| 王濬 · 筑舰 | [4744@10569](https://wiki.biligame.com/msgs/index.php?oldid=10569) | 一般技 | 800001 限出牌阶段一次，至少两名装备区有牌的角色分别摸牌。 |
| 周仓 · 忠勇 | [2971@38852](https://wiki.biligame.com/msgs/index.php?oldid=38852) | 一般技 | 700002 在攻击被闪抵消后交出实际应答牌，再检查对接收者追击的条件。不能与界周仓同名规则互换。 |

后五项维持普通压制行为。材料审计另把分配实体牌、记录牌名或类别、将入弃牌堆的牌置为附牌单列。弃牌分配同时收录随机和指定两类描述，执行策略仍须分别确定。分牌证据排除分配伤害、技能和非牌标记的表述。

## 现行修订和已发行程序的差异

[逐条核查记录](../content/skill-materials/installed-reviews.json)覆盖 79 个版本、133 个初始技能、139 个有序程序。34 个武将的 57 个技能在已发行绑定中固定了武将页修订，另 45 个武将的 76 个技能只固定页号。逐条比对时保留原绑定的来源范围，不把本次发现的技能修订倒填为发行依据。核验离线断点时会对比武将姓名、性别、体力、模式和势力。羊祜、裴秀和王濬的来源写作「群（晋）」，已发行身份使用「群」，三者另列待核。

核查 2 个限定技、4 个觉醒技及阶段次数、轮次、距离、目标和时机等条件后，新五人池有 117 条在所列字段内未见差异，3 条范围偏窄、1 条方向不同，另有 12 条存在释义或时机疑问。详见 [P0 材料对照表](unified/p0/materials.md)。条件标记用于定位原句，可能重叠。运行时证据和具体程序按标识查阅。任何未决项阻断相应的材料候选。所列字段内一致也不自动获得生成或发行资格。

| 当前出处和程序 | 核查结果 |
| --- | --- |
| [郭嘉 · 遗计 2051@28314](https://wiki.biligame.com/msgs/index.php?oldid=28314) · 300007 | 旧标准五人种子 1，第 166 步放弃首点会丢失后续机会。新五人池种子 21 第 25 步放弃后，第 26 步仍能分配第二点的两张牌。 |
| [貂蝉 · 离间 3608@20517](https://wiki.biligame.com/msgs/index.php?oldid=20517) · 200007 | 新池第 33、34 步先选 0 号，再选 1 号。第 35 步确认后，1 号收到来自 0 号的决斗。旧标准局种子 0 第 55 步也得到相同方向。修订所述方向为 1 向 0。无懈窗口另待复核。 |
| [杨阜 · 借兵 3667@31298](https://wiki.biligame.com/msgs/index.php?oldid=31298) · 300016 | 旧单扩展五人种子 0 第 47 步有两个合法目标仍可放弃。新五人池种子 21 第 18 步只能选合法目标，两端均拒绝注入空选项。 |
| [羊祜 · 明伐 3674@11379](https://wiki.biligame.com/msgs/index.php?oldid=11379) · 1500001 | 杨阜用扞难与羊祜拼点。65、5 号牌的点数分别为 11、10。两版均由杨阜获胜，羊祜受到 1 点伤害。若按明伐调整被挑战者的点数，则 10 加至 12，胜负翻转。 |
| [程昱 · 贲育 4000@43437](https://wiki.biligame.com/msgs/index.php?oldid=43437) · 1300002 | 第 51 步本人一张、来源九张。旧版将手牌补至五张，实际摸四张。新池按手牌差补摸，单次最多五张，实际摸五张。逐张比对牌堆和入手记录。参见[两版的补摸计算](../engine/skill-dsl/reserve-book.ts)。 |
| [曹纯 · 缮甲 2476@43400](https://wiki.biligame.com/msgs/index.php?oldid=43400) · 1900002 | 3 号弃置 51、18、65 三张基本牌后，锦囊获得距离放宽。第 9 步使用 30 号火杀时，两版都能打到 2、4 号。打向距离为二的 0 号会被拒绝，原局保持不变。 |
| [谋夏侯惇 · 清俭 13704@43168](https://wiki.biligame.com/msgs/index.php?oldid=43168) · 2700001 | 从同一局面的第 5 步分两路，3 号均弃置 30 号牌一张。结束出牌后强制弃置，0 号可发动并返还原牌、摸一张。用作制衡费用时，0 号仍有额度却未获询问。两版均能复现。 |

[七条见证](../tools/skill-materials/witnesses.mjs)均从选将开始，仅从行动者能看到的命令中选择。每条的 `context` 记录新池场景、种子、修订号及关键结果，`control` 记录对应的旧局对照。前三条对照使用旧标准局或单扩展局，后四条使用相同名单与种子的旧五人池。是否一致按新池观测与所列字段的预期判断。

- 遗计、离间、借兵、明伐使用名单 2047、2086、3670、3998、3664 和种子 21。借兵选第一个候选。复现明伐差异时，在修订号 15 至 17 依次选下标 1、2、0。
- 贲育使用名单 3998、351、228、2047、1536 和种子 18。缮甲与清俭使用种子 21，名单前四项为 13676、2086、3670、3998，末项分别为 2475、2122。
- 未决释义和修订差异都会阻断对应的单条材料与整组生成。`--issues` 列出 12 条释义疑问和 4 条差异的审查边界。已安装的旧程序仍保留原有运行和恢复权限。

```sh
node tools/skill-materials/installed.mjs --check
node tools/skill-materials/installed.mjs --issues
node tools/skill-materials/installed.mjs --page 4000
node tools/skill-materials/installed.mjs --details
node tools/skill-materials/installed.mjs --witnesses
node tools/skill-materials/installed.mjs --checkpoint /path/to/private-checkpoint
node tools/skill-materials/installed.mjs --require-aligned
```

`--check` 核对完整集合、程序顺序、来源、审阅字段和摘要。`--checkpoint` 重新解析私有断点，复核所有现行技能的规则指纹、所列条件、武将身份和原始页面摘要。`--require-aligned` 在上述差异、未决项和势力写法未解决时失败。复核记录与输出都不包含技能原文。

## 规则文本与修订边界

导入时，版本对比的划去段落不进入现行规则指纹，增改段落保留。注音和悬浮框同时保留显示值与补充说明，避免丢失军争与团战的不同次数。纯删文造成的空规则会中止该页解析。

[凤魄修订 43260](https://wiki.biligame.com/msgs/index.php?oldid=43260) 的末个技能模板以表格结束符收尾。仅在页面 ID、标题、修订、四个模板和最后历史标签均匹配时修复闭合符。修订记录带有 `terminal-table-close`，覆盖经典、国战及三段独立历史。其他修订继续严格解析。

## 覆盖范围与身份

入口使用 `分类:武将`、`分类:技能` 的 MediaWiki 分页接口，不使用默认“经典”筛选，也不依赖技能图鉴每张表最多 1000 条的展示上限。每个分类必须耗尽 continuation，再核对去重后的页面数与 categoryinfo 计数。武将页和技能页均按批获取其真实 pageid、revision id、修订时间、归属与版本。

分类 994 和 995 的主名字空间目录各自按页面 ID 排序，将 `[pageId,title]` 数组序列化为 UTF-8 JSON 后计算 SHA-256。`source-scope.json` 固定枚举结果。实收页需逐项匹配目录中的 ID、标题、名字空间和分类。清单中的 `pending` 只列尚未抓取的目录项，校验器将它们和已抓取的规则页、排除页、附属页及解析缺口合并，复算整份目录摘要。等量替页、重复计数、删除缺口、加入未枚举的同名页均不能通过。原始 `expected` 和 `enumerated` 仍分别记录分类元数据与主名字空间目录的数量。

已关联技能身份由技能页面 ID、所属武将页面 ID、技能版本共同构成。一个名字可以在多个武将上具有不同规则，一个武将页也可以同时存在经典、国战、1V1、觉醒、使命等形式。解析器保留所有显式版本和描述字段；缺失任何声明版本的描述会报告失败。

根据图鉴修订 43539，排除以下武将包：

| 分类 | 精确武将包 |
| --- | --- |
| 废案武将 | 废案武将 |
| 活动场 NPC | 守卫剑阁（英魂）、守卫剑阁（器械）、驱鬼逐邪、守卫剑阁2026（魏）、守卫剑阁2026（蜀） |
| 特殊关卡 NPC | 缘包、武将试炼专属、摸金模式专属 |

保留其他分类，包括标准/神话、界限、将成名、界将成名、SP、袖里乾坤、将星独具、兵势、龙血玄黄、谋攻、始计、限时、国战和 1V1。`限时武将-缘包` 是保留项，不能因为包含“缘包”二字就被排除。缺少包归属的页面标记 `unresolved`，不能静默归入可用武将。新增 NPC 包需要重新核对图鉴并更新精确排除表。

### 已核对的页面例外

[清俭修订 43168](https://wiki.biligame.com/msgs/index.php?oldid=43168)中三个历史版本有相同的规则指纹，均需保留非使用导致的移动、数量下界和分配附属牌。[方遒](https://wiki.biligame.com/msgs/index.php?oldid=29729)的预测验证、效果加值、再次发动各有证据。[正朔](https://wiki.biligame.com/msgs/index.php?oldid=36312)的洗牌与全手牌弃置分开。[挟志](https://wiki.biligame.com/msgs/index.php?oldid=38873)区分蓄力溢出、手牌上限和使用次数。

[征荣修订 43338](https://wiki.biligame.com/msgs/index.php?oldid=43338)明确列为锁定技。现役武将中原先待核的最后一项保留类型已关联来源修订，`content/skill-kinds.ts` 的 23 项现均要求技能页和修订号。

[势邓艾的凿险](https://wiki.biligame.com/msgs/index.php?oldid=43271)在消耗蓄力点时检查本次用量，并按阈值从弃牌堆取牌。[谋姜维的挑衅](https://wiki.biligame.com/msgs/index.php?oldid=43105)包含消耗和获得蓄力点两种操作。分别核对触发、支付、变更和查询。护甲、蓄力等有数值的资源各自保留依据。弃牌堆是独立区域，仅引用该区域不会推导出弃牌动作或从牌堆检索。

[伤逝](https://wiki.biligame.com/msgs/index.php?oldid=35282)的手牌阈值、[姻礼](https://wiki.biligame.com/msgs/index.php?oldid=20059)的装备牌进入弃牌堆、[法恩](https://wiki.biligame.com/msgs/index.php?oldid=10890)的翻面或横置后、[方遒](https://wiki.biligame.com/msgs/index.php?oldid=29729)的指定技能执行后，分别需要独立触发证据。[迫威](https://wiki.biligame.com/msgs/index.php?oldid=40631)的暗置与禁止明置也分别抽取。同一队列关系与距离查询分开记录。

[昭凶修订 43532](https://wiki.biligame.com/msgs/index.php?oldid=43532)的经典和巅峰版本都涉及变更势力、获得技能、修改另一技能。三类操作各自需要分句证据。巅峰版本的「已发动」表示使用状态，不能据此推断牌名。技能名有引号时，获得该技能不会自动产生写入标记的候选。

[雄争修订 38528](https://wiki.biligame.com/msgs/index.php?oldid=38528) 的版本栏填写“身份”，马腾第 2 项技能只有一个明确的经典描述。保留原标签，按实际字段生成一条记录。新修订、第二个描述或不同的武将、技能名、序号都要求重新检查。

[扬威修订 38659](https://wiki.biligame.com/msgs/index.php?oldid=38659) 涉及攻击次数增加、无距离限制和无视防具。三项分别提取。“获得标记”和“获得技能”有不同候选。“可以摸牌”中的“以”不引入一笔牌费。

页面存在格式错误时，只修复下表对应修订的精确结构。其他修订及不符合预期的字段仍按严格模式解析。所有修复保留页号、修订号和修复种类。

| 页面与修订 | 处理依据 |
| --- | --- |
| 刘谌 [41491](https://wiki.biligame.com/msgs/index.php?oldid=41491) | 单一武将模板后多出一行闭合符 |
| 神司马懿（应天）[37480](https://wiki.biligame.com/msgs/index.php?oldid=37480) | 跳过重复的空别称字段，按页面实际所属的废案包排除 |
| 牛金 [34824](https://wiki.biligame.com/msgs/index.php?oldid=34824) | 有明确 1V1 模式与获取方式，未填普通武将包，保留该版本 |
| 魏、蜀、吴、群势力武将 [39992](https://wiki.biligame.com/msgs/index.php?oldid=39992)、[40000](https://wiki.biligame.com/msgs/index.php?oldid=40000)、[40001](https://wiki.biligame.com/msgs/index.php?oldid=40001)、[40553](https://wiki.biligame.com/msgs/index.php?oldid=40553) | 各页明确标注为国战资料存放页，保留页面及其技能材料并单列，不能当成四个可玩武将 |
| 其他角色 [41474](https://wiki.biligame.com/msgs/index.php?oldid=41474) | 武将包字段为「无」，经典获取方式标明是工具页。保留其他角色获得的技能及其历史版本，不当成独立武将 |
| 眩惑武将 [40733](https://wiki.biligame.com/msgs/index.php?oldid=40733) | 用于记录界法正国战眩惑技能表，保留技能版本及来源，单列资料页 |

## 数据与语义边界

`generals.json` 保存武将身份、分类和来源。`skills.json` 保存每个技能版本的身份、类型、来源修订、规则指纹与能力需求候选。`manifest.json` 保存抓取数量、解析数量、未解决项、来源状态以及每个已发布数据文件的字节数和 SHA-256，用于检测不一致快照。

需求标签通过规则文字中的词法线索提取，供检索和人工语义建模使用。它们不能当作技能编译器，也不能证明完整覆盖。例如“防止伤害”会同时提示伤害和事件取消需求；“获得技能”与“获得牌”必须在后续建模时区分。未知条件、事件次序、数量公式、实体区域、窗口归属都必须由真正的 DSL 明确表达并接受其准入检查。

材料条目始终有 `admission: material-only` 与 `reviewStatus: unreviewed`。获取完整的来源快照，只能把 `status` 变为 `complete`，不会改变这两个语义字段。材料库不得直接注册到游戏引擎。

| 需求层面 | 候选标签 |
| --- | --- |
| 卡牌流转与视图 | card.draw、move、discard、viewAs、use、respond、reveal、inspect、deckOrder、search |
| 生命值与标记 | health.damage、lose、recover、max；mark.write |
| 技能和规则 | skill.acquire、disable；rule.modify；usage.limit |
| 时序和事件 | phase.control；turn.extra；event.cancel、replace；history.query |
| 交互和响应 | choice.request、simultaneous；response.delegate |
| 判定和对抗 | judgement.resolve、replace；contest.pindian |
| 状态和身份 | status.chain、turnOver；relation.distance、seat；character.transform；mission.state；equipment.slot；faction.change |

本仓库不分发第三方描述原文、台词、人物故事、插画或音频。网络响应只在内存中解析；最终材料保留机制标签、规则指纹和可回溯的来源链接。五组示例使用独立摘要并明确保留尚待裁定的语义问题。

## 从材料机制追溯运行时证据

[逐项对照](../content/skill-materials/capability-links.json)按材料词表顺序保存每个机制的候选范围和待核问题。用 `node tools/skill-materials/capabilities.mjs --check` 校验对照，使用 `--details` 可查看每项的词法命中数、分句证据数、模型选择数以及候选规则的实际操作、调度函数、读写范围和契约名。

| 证据层级 | 机制数 | 可验证内容 |
| --- | ---: | --- |
| 有装载规则作为候选 | 66 | 当前产品池中有具体 DSL 规则和触发点，实际操作表包含列出的每个原子。只支持对照中写明的局部行为。 |
| 仅有宿主效果路径 | 1 | 额外回合可以降为宿主效果，有类型化构造位置及分发分支，当前无已装载产品规则引用此操作。 |
| 缺少直接见证 | 52 | 保留缺口说明。例如固定势力筛选无法比较两个角色的实时势力，固定程序开局必选也无法证明按条件切换至必须发动。 |

[观星](https://wiki.biligame.com/msgs/index.php?oldid=40222)的准备阶段程序把存活人数作为观看张数的参数。对照调用已安装程序，在八个座位中分别保留一至八名存活角色，核对存活人数与五的较小值，濒死角色仍占座。这个操作测试只覆盖经典版直接持有技能时的取牌数量。

119 个机制共有 87 个不同的装载规则 ID 和 129 个不同的候选原子。标签不是可执行接口。即使候选引用成立，仍须逐项验证费用、选择权限、时序和余下的规则语义。版本按各自选中的标签统计，同一版本可以关联多个缺口。没有选中缺口的版本仍然没有准入资格。

[校验器](../tools/skill-materials/capabilities.mjs)将 [原子注册表](../engine/atomic/registry.ts) 与 [能力清单](unified/ability-inventory.json) 核对，并通过技能键、规则 ID、触发点和操作名验证关联。声明和调度位置应与当前源码摘要一致。CI 还会独立重建清单。对照不复制源码位置或整份清单的摘要。词表缺行、重复、遗漏规则、引错操作、孤立的宿主构造、证据过期以及伪造准入均会失败。程序能验证引用和计数，语义等价和形式契约的证明范围需分别复核。

## 响应语义与署名复核

2026-12-29 04:00:30 UTC 对照 47 个标题，其中取到 19 页，28 个缺页。补查元数据保留在 `source-scope.json` 的 `ruleAudit`。离线复建时提取九条现行经典技能和一条装备规则，逐项核对标题、所属武将、修订和规则指纹。角色的用牌限制按当前响应者的行为判断。

| 响应情形 | 逐页依据 |
| --- | --- |
| 目标以闪响应杀，属于使用 | [界周仓](https://wiki.biligame.com/msgs/index.php?oldid=38853)同时规定本回合禁用经忠勇获得的牌。[周仓](https://wiki.biligame.com/msgs/index.php?oldid=38852)、[马超](https://wiki.biligame.com/msgs/index.php?oldid=19866)对闪的表述一致。 |
| 决斗中的杀属于打出 | [吕布](https://wiki.biligame.com/msgs/index.php?oldid=39350)在同一条无双中区分了闪避和决斗的连续响应。 |
| 护驾的协助者打出闪 | [曹操](https://wiki.biligame.com/msgs/index.php?oldid=26603)与[界曹操](https://wiki.biligame.com/msgs/index.php?oldid=30694)分别规定，其他魏角色打出后，主公视当前情境完成使用或打出。[八卦阵](https://wiki.biligame.com/msgs/index.php?oldid=26100)的判定替代也保留这两类情境。 |

同批搜索「起许劭」仅命中盈门、评鉴和台词查询工具。未取得武将页，不能改动归属。[战功](https://wiki.biligame.com/msgs/index.php?oldid=27763)和[修订汇编](https://wiki.biligame.com/msgs/index.php?oldid=43543)提到极略神司马。保留两处线索，禁止据此替换[连破](https://wiki.biligame.com/msgs/index.php?oldid=41249)和[极略](https://wiki.biligame.com/msgs/index.php?oldid=43137)各自标明的神司马懿。19 页中均未找到「窥目」的字面提及。以上核查不会补写缺失的技能正文。

### 武将主页的规则问答

[问答核查](../content/skill-materials/clarifications.json)覆盖 771 个主页修订，独立保留非空字段的页号、修订、原始页及字段摘要、按原文顺序排列的问答对指纹。54 个主页有非空字段，其中 52 页共 231 条模板问答，[界魏延](https://wiki.biligame.com/msgs/index.php?oldid=40567)另有一条纯文字问答。[夏侯氏](https://wiki.biligame.com/msgs/index.php?oldid=41592)留的是空参数占位，不计作问答。[势辛宪英](https://wiki.biligame.com/msgs/index.php?oldid=41729)的编者注明三条由其自行撰写，单列为 `editor`。

问答仅供解释具体交互，不作为独立技能版本，也不自动赋予任何技能执行资格。现行 79 个身份中有 11 个主页共 44 条问答。例如[大乔](https://wiki.biligame.com/msgs/index.php?oldid=41790)第 5 条要求转移杀时排除已弃装备带来的范围，[司马懿](https://wiki.biligame.com/msgs/index.php?oldid=41785)第 2 条排除伤害来源判定区内的牌。按页和序号引用，不能将同名技能的答案直接套给其他修订。使用 `node tools/skill-materials/clarifications.mjs --checkpoint ../bwiki-checkpoint` 从私有断点离线核验，`programs.mjs --checkpoint` 同时检查全部主页问答。

### 用规则参数生成程序

[规则参数](../content/skill-materials/source-rules.json)来自[整句解析器](../tools/skill-materials/source-rules.mjs)。解析器对同一条款的不同武将和模式使用相同语法，从整条正文识别触发者、动作、材料区域、费用条件、数量、方向和响应方式。读到额外条件或不支持的尾句就停止匹配。全句指纹绑定参数，每条匹配的来源身份、技能和武将修订另行核对。已审核的程序还必须在相应分句找到经校验的模型选择。

| 通用规则 | 完整命中版本 | 保留的差异 |
| --- | ---: | --- |
| 牌面转换 | 35 | 牌与手牌、颜色与花色、时机、能否打出 |
| 距离计算 | 25 | 计算方向和带符号的修正量 |
| 可选摸牌 | 21 | 使用锦囊、离开装备区、手牌耗尽、结束阶段、摸牌阶段加成 |
| 受伤获牌 | 13 | 整次或逐点、从伤害来源取牌或取得伤害牌、额外摸牌 |
| 势力协助 | 6 | 请求牌名、协助者势力和响应语义 |
| 改判 | 11 | 允许的区域、颜色、原判定牌的去向 |
| 双向转换 | 8 | 两个方向、杀的牌类与闪的牌名 |

`node tools/skill-materials/source-rules.mjs --checkpoint ../bwiki-checkpoint` 对全部 2,648 个版本重算参数，得到 30 个完整表述，共 119 个版本。另有 2,529 个版本不在这七类语法内。119 个命中版本中，19 个属于历史版，24 个标为衍生技，两类可以重叠。命中数与前文机制词表的条目数独立统计。

`programs.mjs --plan` 逐版本输出识别出的 `expression` 和准入阻断原因。未单独审定的同文版本、只能识别参数但执行域尚未厘清的版本继续阻断。例如黑色手牌转闪可以提取颜色、手牌和响应方式，是否适用存牌仍需单独解决。参数生成依然经过标准编译器和安装程序比对，不能以匹配条文直接取得技能或进入武将池。

## 从材料生成候选规则

`tools/skill-materials/programs.mjs` 逐项列出 2,648 条材料、1,010 个保全模式和另外 32 个实收模式。每条材料都带有页号、修订、模式、历史标识、技能 ID、规则指纹和阻断原因。未关联规则保留空武将页号。排除范围、未采页、派生或附属规则、仅有历史版、模式不匹配、来源缺失、机制缺口和需复核项均不能自动补成可运行技能。完整武将只允许归属明确、支持身份模式的现行经典版，必须同时对齐保全清单和实收技能，逐项核对名称、顺序和页号。

`program-reviews.json` 固定 67 种已逐条核对的规则形式和 90 个独立的来源记录，包括武将与技能的原始修订摘要、身份信息、输入证据和生成程序摘要。工具按已核对的整条规则和对应页面生成 DSL，调用现有编译器检查结果。即使两条技能描述完全相同，另一武将或另一模式也需要独立证据。已登记的完整武将额外核对身份与每个已编译程序。未收齐的武将只能导出单条候选，例如貂蝉的闭月不能补齐离间。[缮甲 2476@43400](https://wiki.biligame.com/msgs/index.php?oldid=43400)的距离范围和已装载实现有差异，保留明确阻断项。

单条导出也必须与已有身份的技能页、修订、技能键、程序类型和编译结果完全一致。马术在已装载的不同角色上分别使用旧规则、规则库和距离拦截程序，不能因同文而替代。同一身份全组另查顺序。[甄姬](https://wiki.biligame.com/msgs/index.php?oldid=30726)的保全表与当前技能序号均为洛神、倾国，早期产品池按倾国、洛神排列。两者次序不同期间，该组保留 `installed-order-mismatch`，单条洛神仅供审核。

当前可生成糜竺、马忠、邓芝、谋郭攸之、曹操、界曹操、郭嘉、界郭嘉、曹昂、乐进、满宠、SP庞德、杨阜、郝昭、郭淮、吴班、牵招、荀彧、界荀彧、张辽、许褚、曹仁、刘备、诸葛亮、华佗、大乔、陆逊、关羽、赵云、甘宁、吕布、吕蒙、孙权、黄月英、司马懿、界司马懿、张飞、黄盖、周瑜、孙尚香、界典韦和典韦的完整经典身份候选，共 42 组。

[乐进](https://wiki.biligame.com/msgs/index.php?oldid=33209)在他人结束阶段支付基本牌，对方弃装备才由乐进摸牌。[满宠](https://wiki.biligame.com/msgs/index.php?oldid=21351)的峻刑要求与每张已弃手牌的类别都不同，御策则只展示一张手牌。[SP庞德](https://wiki.biligame.com/msgs/index.php?oldid=38767)先看对方所弃是否为杀，再根据最新体力值和目标合法性判断能否决斗。[SP曹仁的伪溃](https://wiki.biligame.com/msgs/index.php?oldid=38749)单独核验，励战的阶段结束次序仍待确认。

[吕蒙](https://wiki.biligame.com/msgs/index.php?oldid=41584)的问答第 1、3 条区分本人在决斗中打出杀与火攻时弃置杀。[克己 3499@38755](https://wiki.biligame.com/msgs/index.php?oldid=38755)按本人出牌阶段的使用或打出记录判断。新规则即使不用弃牌也提供选择，早期规则保留溢出时才询问的行为。[界吕蒙的克己 3721@38756](https://wiki.biligame.com/msgs/index.php?oldid=38756)虽与原版同文，仍独立核验。勤学和衍生技攻心尚未纳入生成，不能导出完整界吕蒙。

[曹昂 3439@38931](https://wiki.biligame.com/msgs/index.php?oldid=38931)的两条规则问答解释了[慷忾](https://wiki.biligame.com/msgs/index.php?oldid=38859)的自身目标。自己成为杀的目标时距离为零，可以发动摸牌，因不能交给自己而停止。距离一以内的其他目标收到牌后展示该牌，若是装备，由接收者选择是否使用。

[界曹操 467@35234](https://wiki.biligame.com/msgs/index.php?oldid=35234)的[奸雄](https://wiki.biligame.com/msgs/index.php?oldid=30707)按整次受伤选择一次，先获得仍在处理区的伤害材料，再摸一张。没有可领取伤害牌时仍提供摸牌选择。[标准版奸雄](https://wiki.biligame.com/msgs/index.php?oldid=30691)只有领取伤害牌的效果，无牌可领时不提供选择。两版的护驾分别绑定各自的修订。

[荀彧 2150@34831](https://wiki.biligame.com/msgs/index.php?oldid=34831)和[界荀彧 2153@34070](https://wiki.biligame.com/msgs/index.php?oldid=34070)的驱虎分别核验同文修订，要求目标体力值更高且可以拼点，平局与失败走同一分支。两版节命均按每点受伤选择存活角色。前者[按体力上限补牌且至多补至五张](https://wiki.biligame.com/msgs/index.php?oldid=20699)，后者[先摸两张再核算是否为技能拥有者摸一张](https://wiki.biligame.com/msgs/index.php?oldid=20702)。

[郭嘉的遗计](https://wiki.biligame.com/msgs/index.php?oldid=28314)按每点伤害独立询问，即使放弃首点也能接受第二点。发动者同时查看牌堆顶两张牌，逐张选择顺序和获得者，可以交给同一人或自己。其他座位看不到待分配的牌面。核对新版程序时保留旧存档的固定顺序与接受后继续询问的行为。

[界郭嘉](https://wiki.biligame.com/msgs/index.php?oldid=34830)的天妒仅领取仍可获得的判定牌，遗计按每点伤害决定是否摸二和再分配至多两张当前手牌。郭嘉、戏志才的同文天妒独立核查，不借用界郭嘉的技能槽。[郝昭的镇骨](https://wiki.biligame.com/msgs/index.php?oldid=20846)在两个回合结束时分别按当前手牌数计算，五张的限制仅用于补牌。

[牵招的势吓](https://wiki.biligame.com/msgs/index.php?oldid=27886)在经典描述中同时列出身份与团战或斗地主的规则。候选证据保留整个字段及两个分段各自的指纹。只选身份段，拼点获胜后的防止伤害限本人，平局和失败均随机弃牌。杨阜的扞难使用独立的拼点通道，平局不造成伤害。

[吴班的进讨](https://wiki.biligame.com/msgs/index.php?oldid=36700)在同一槽组合三条杀的距离查询、一条共用次数修正及一条出牌记录，按第一次和第二次使用处理响应与伤害。[郭淮的精策](https://wiki.biligame.com/msgs/index.php?oldid=21358)在出牌阶段结束时按本阶段的用牌记录和当前体力比较。准入工具重编译已登记的记录类程序并核对所有产物，不向未登记身份开放此类导入。

[杨阜的借兵](https://wiki.biligame.com/msgs/index.php?oldid=31298)在受伤后有合格目标时必须选择，排除本人和伤害来源。旧存档的放弃分支单独保留，不能用于这个新版候选。

交牌程序只复核已登记身份。糜竺核对点数和、初始摸牌与手牌上限，马忠按受赠者限次并跟踪同一实体杀。邓芝的急盟按体力值交牌，可交牌不足时沿用尽量交出的解释，率言则在弃牌阶段开始核对手牌数与交牌方向。谋郭攸之分别核对缺少牌名、不同牌名数与本回合弃置牌的实体来源。

张辽的突袭与许褚的裸衣分别验证替代摸牌和放弃分支。刘备的仁德按本阶段首次达到第二张计算回复，激将与曹操的护驾各自核对求援牌名、势力及使用和打出窗口。大乔的流离按弃牌后的攻击范围筛选转移对象。曹仁的据守由结束阶段摸三张与翻面操作组成。

[界司马懿 1178@34826](https://wiki.biligame.com/msgs/index.php?oldid=34826)的[反馈](https://wiki.biligame.com/msgs/index.php?oldid=20129)每点伤害分别询问，[鬼才](https://wiki.biligame.com/msgs/index.php?oldid=20130)允许手牌与装备改判。标准版[反馈](https://wiki.biligame.com/msgs/index.php?oldid=20125)按整次伤害询问，[鬼才](https://wiki.biligame.com/msgs/index.php?oldid=20127)只允许手牌。两个版本均只处理存活伤害来源的可获得牌，改判牌从实际可打出的自有区域选取。

周瑜的英姿由摸牌阶段选择和摸牌数量修正两条规则组成，反间要求先猜花色，再交牌、展示并比较。孙尚香的结姻与枭姬分别核对出牌阶段支付、目标条件和离开装备区后的摸牌。两个完整武将的技能顺序和各项证据均受重放校验。孙权的制衡按弃置数摸牌，救援仅在主公收到其他吴角色的桃时增加一点回复。

赵云的[龙胆](https://wiki.biligame.com/msgs/index.php?oldid=43505)在同一技能槽里顺序保留两个转换方向，按闪的牌名和杀的牌类分别判定。运行时按手牌、存牌和装备的具体可用性检查转换材料。SP赵云的龙胆和界甘宁的奇袭各有独立证据，缺少冲阵和奋威时不能生成完整武将。

[典韦 1058@41720](https://wiki.biligame.com/msgs/index.php?oldid=41720)的[强袭 1059@39432](https://wiki.biligame.com/msgs/index.php?oldid=39432)按出牌阶段限一次，同阶段更换目标不重置。依据费用在前、攻击范围内的目标在后的顺序，弃置已装备的武器时扣除该牌再计算距离和攻击范围。这是对条文次序的解释，未找到独立的官方问答佐证。[界典韦的强袭 4656@20696](https://wiki.biligame.com/msgs/index.php?oldid=20696)单独核验，按出牌阶段和目标的组合限一次。两者既不互相借用次数，也不采用国战或 1V1 的规则。

```sh
node tools/skill-materials/programs.mjs --check
node tools/skill-materials/programs.mjs --plan > /tmp/opensha-material-plan.json
node tools/skill-materials/programs.mjs --emit msgs-1058-classic > /tmp/opensha-1058.json
node tools/skill-materials/programs.mjs --emit msgs-351-classic
node tools/skill-materials/programs.mjs --skill 'biligame-msgs:skill:3606:2086:%E7%BB%8F%E5%85%B8'
node tools/skill-materials/programs.mjs --replay /tmp/opensha-1058.json
node tools/skill-materials/programs.mjs --replay /tmp/opensha-material-plan.json
node tools/skill-materials/programs.mjs --checkpoint /path/to/private-checkpoint
```

`--replay` 从当前仓库重新生成整份计划、单条候选或完整武将并逐字节核对，拒绝篡改正文后重算摘要、重复字段和额外数据。保留命令行原始输出进行重放。`--checkpoint` 只读离线断点，重算两类整页摘要并核验身份字段。缺失断点会中止。所有输出保持 `material-only`，不会写入正式武将池，不改变采集完整性、规则复核或运行时准入状态。

## 执行与验证

需要支持标准 `fetch` 的 Node 运行时，无额外 npm 依赖。

```sh
node tools/skill-materials/import.mjs
node tools/skill-materials/verify.mjs
node tools/skill-materials/verify.mjs --require-complete
node --test tools/skill-materials/index.test.mjs
```

导入器串行请求，间隔至少 1250 ms；每批最多 50 个页面。网络超时、MediaWiki 错误、分页异常、同名冲突、页面归属缺失、描述缺失都会进入失败路径。HTTP 401、403、567 不重试；临时的 429/5xx 有有限重试。未完成返回退出码 2，异常返回 1。已有完整快照时，失败只写 `last-attempt.json`，保留原完整数据。

普通 `verify.mjs` 检查快照内部一致性，并明确输出实际来源状态；`--require-complete` 额外要求全量来源获取完成，因此当前快照在此模式下应当失败。这样既能验证工具自身，也不会把来源不可访问假装为完成。PR 中必须分别报告这两类结果。

从可追溯档案离线重建：

```sh
node tools/skill-materials/import.mjs --from-archive /path/to/authorized-export.json --output /path/to/new-snapshot
```

档案对象由 `generalPages`、`skillPages`、`inventories`、`failures`、`indexSource`、`fetchedAt` 组成。页面结构保留 MediaWiki `query.pages` 返回的 pageid、title、revisions/slots/main；每个 inventory 包含 category、expected、enumerated、complete 和分页枚举得到的 members。`collect()` 返回这个结构，但程序默认不持久化含第三方原文的响应。目录项需含 pageid、title、ns 和 type，分类元数据需含 categoryPageId。导入器核对目录、实收页面和逐项归属，调用方声明 `complete` 不能弥补缺页。

测试覆盖嵌套模板和链接分隔、同名技能跨版本身份、精确 NPC 排除、缺版本拒绝、来源分页去重、访问保护立即停止、缺页不能通过完成检查、失败不能覆盖旧完整快照。测试中使用自造规则，避免依赖实时站点或重分发原始条文。

## 分批审核候选机制

支付或标记候选收窄时，程序按旧规则重建请求摘要，仅在正文、类型、其他候选和原回答中每一项的分句证据完全相同时重用已校验的结果。重排后的编号必须再次通过程序校验。已选证据发生改变或新增候选时，旧结果不能代替新分析。

`analyze.mjs` 从指定的私有采集断点离线读取已成功的页面，不补发 Wiki 请求。默认只重放本地分析凭证。使用 `--request` 才会读取环境变量 `OPENAI_API_KEY`，向 OpenAI Responses API 发送当前批次的公开技能文字、类型和有限候选。不得将私有断点目录、原始正文或凭据提交进仓库。

```sh
node tools/skill-materials/analyze.mjs --checkpoint ../bwiki-checkpoint --work ../bwiki-review
node tools/skill-materials/analyze.mjs --checkpoint ../bwiki-checkpoint --work ../bwiki-review --request --max-batches 1 --concurrency 1
node tools/skill-materials/analyze.mjs --checkpoint ../bwiki-checkpoint --work ../bwiki-review --request --concurrency 2 --budget-micros 3000000
```

默认每批 8 项，最多 3 个并发，默认工作目录预算为 3 美元。估算采用 `gpt-4.1-mini-2025-04-14` 输入每百万 token 0.40 美元、输出 1.60 美元，缓存命中仍按普通输入计算。程序先以输入字节数、格式余量和最大输出预留，再按用量回填。续跑前先核验工作目录中每个批次的状态、唯一请求键、返回行数和费用。已知用量会重新计价，未知扣费保留预留金额。账目不符或同一输入重复获准时中止新请求。预算不替代服务方账单，不对其他目录或进程的消费作承诺。

八类标签为触发、前提、作用对象、费用、状态、交互、时序与原子能力。第 0 分句是类型字段，正文从第 1 分句开始。模型只选取原文可定位的候选编号，程序逐项检查编号范围、唯一性、词表、页修订与规则指纹。缺少能力需明确标记 `unmapped`。完全相同的输入依策略指纹复用结果，发布时按每个技能版本还原独立身份。中断后先检查已验证批次，对传输状态不明的请求保留费用预留并隔离，单项结构错误最多补做一次。所有分析记录保持 `unreviewed` 与 `material-only`，不生成可执行代码。

同页同模式的历史模板使用独立的历史版本标识，保留当前与历史记录，即使规则指纹相同。模型输入按文本、类型、证据位置和标签词表去重。每个输入的触发条件、前提、目标、费用、状态、交互、时序、原子能力各自拥有独立枚举，跨行或跨字段选项不能通过本地检查。初次格式试跑留下的有效凭证与不确定扣费记录一并保留。八阵的视为装备与愁醴的游戏外引入已分别加入候选词表。

## 离线发布与证据核对

`publish.mjs` 从私有采集断点重新提取候选，读取已校验的批次日志。整个发布过程禁用网络，忽略工作目录中的汇总文件。保持原断点及其时间戳不变可重复生成相同文件。使用独立输出目录，核验后再更新受版本控制的快照。

```sh
node tools/skill-materials/publish.mjs --checkpoint ../bwiki-checkpoint --work ../bwiki-review --output ../bwiki-audit
node tools/skill-materials/verify.mjs ../bwiki-audit
node tools/skill-materials/verify.mjs ../bwiki-audit --require-analysis
```

`evidence.json` 中的 `coverage` 统计所有版本，包括未关联规则。每种原子能力分别记录整段词法匹配的版本数 `lexical`、存在分句证据的版本数 `witnessed` 和有该项模型选择的版本数 `selected`。每版每个标签只计一次。校验器从材料、分句坐标和已检查选择重新计算八个维度的计数、标签计数和待核标记。某版有多个标记时只在 `flaggedVersions` 计一次。

`lexicalOnlyVersions` 记录至少一项词法匹配没有独立分句支持的版本。这些匹配不能作为审核结果引用。`withoutSelectedTrigger` 单列未选出触发时机的版本，其中包括六经的静态分类、愁醴的游戏外牌说明和界小乔红颜的国战第二版花色替代规则。原子能力标记为零缺项也不能消除来源歧义或时序疑点。例如[界曹真司敌修订 43293](https://wiki.biligame.com/msgs/index.php?oldid=43293)的旧版保留 `contradiction` 待核标记，仍需人工判读。

每条技能的 `index` 给出各候选标签可引用的分句序号。整段词法检索可能跨句命中候选，模型只能选择有独立分句证据的标签。`evidence.json` 只保留决策、来源标识、模型与策略指纹。公有校验器复算条目集合、身份、分句坐标和各文件摘要。原文是否对应这些坐标需用相同修订的私有来源复建核对。对原文为「未知」等占位内容的版本，保留来源和缺口 `source-unavailable`，不发送分析请求。采集未完成、分析缺项或存在 `unmapped` 时，发布命令返回 2，严格的 `--require-analysis` 也会失败。即使三类检查都通过，候选机制仍需规则复核与独立的运行时准入。

绝响的修订 38073 和谋黄月英集智的修订 25890 分别在版本栏填入了武将名、历史标签。两处仅按精确页面、修订及字段布局恢复明确存在的经典描述，记录 `declaredVersion`，保留其他历史模板的独立身份。

奇谋修订 38820 的模式清单写作小写 `1v1`，技能正文另有独立的 `1V1技能描述`。保留原标记和两条不同的规则指纹。修订或字段变更时重新检查。
