export const legacy = [
  {
    id:"xinshensu", name:"神速", trigger:"实验桌判定、出牌或弃牌阶段入场前，逐阶段独立询问",
    guard:"阶段未跳过，判定分支还要求摸牌未跳过。牌表有通过 @canUse 的杀，且至少一名他人通过 canDuel。",
    cost:"可选继续。判定连跳摸牌，出牌弃一张手牌或装备中的装备牌，弃牌翻面。", target:"一名可被指定的其他存活者，无通常距离筛选。",
    read:"t.skipped p.life p.hand p.equipment g.rules", write:"t.skipped p.hand p.equipment g.discardPile p.faceDown g.stack",
    steps:[
      ["game.enter maneuvers.beforePhase maneuvers.swift rules.canDuel","phase","check chooseSeat chooseCard","按阶段构造目标和费用组合。无合法项不询问，选继续仅以 checked 标志重入本阶段。"],
      ["maneuvers.swift game.enter use.commit","logSkill skip discard ability.翻面 launch phase","skip discard flip slash continue","先标跳过本阶段，按分支再跳摸牌、弃装备或翻面。以空材料发动普通杀，杀链结束后重入已检查阶段，按跳过流程推进。"],
    ],
  },
  {
    id:"shuangxiong", name:"双雄", trigger:"实验桌摸牌阶段主体和本回合牌面枚举",
    guard:"未被涉猎或庸肆接管。转换只在自己回合，材料的有效颜色须与判定结果相反。",
    cost:"可正常摸牌。发动替换阶段摸牌，用决斗时支付所选一张。", target:"自己判定，转化牌按决斗选择目标。",
    read:"t.seat t.flags p.hand p.storage g.rules", write:"t.flags p.hand p.storage g.resolving g.discardPile",
    steps:[
      ["economy.specialDraw judge.judgeResult","draw logSkill judgeStart judgeResult gain","option judge mark gain","选判定后按改判后颜色置双雄红或双雄黑，获得仍可取得的判定实体，两种颜色都能取。"],
      ["rules.conversions filters.variation filters.printed","duel","face convert play duel","仅手牌或储牌按印刷修正颜色追加决斗选项。标记存在期间可多次转换，换回合清除。"],
    ],
  },
  {
    id:"qiaobian", name:"巧变", trigger:"实验桌判定、摸牌、出牌、弃牌入场前",
    guard:"本阶段未跳过，整论未接管，有手牌且无有效神速。持有神速时直接返回 swift 的结果，即使无选项也不转问巧变。",
    cost:"可直接继续。每次发动须弃一张手牌，附加操作可省略。", target:"摸牌分支至多两名不同他人，出牌分支为两个不同的存活座位。",
    read:"t.skipped p.life p.hand p.delays p.equipment p.disabled g.rules", write:"t.skipped p.hand p.storage p.equipment p.delays g.discardPile g.rng",
    steps:[
      ["game.enter maneuvers.beforePhase","logSkill discard skip phase","chooseCard pay skip continue","选牌后先弃再标跳过。判定和弃牌无附加操作，所有分支末尾以 checked 重入。"],
      ["maneuvers.maneuver permissions.canTake","maneuver.取牌 take","chooseSeat take random","跳摸牌时每次可从有手牌且能被取的他人随机取一张。首取后排除该人再问一次，两次均可止。"],
      ["maneuvers.maneuver maneuvers.canMove maneuvers.relocate","maneuver.调动 maneuver.迁移","chooseCard equip delay signal","跳出牌可移动一件装备到对应未废空栏，或一张延时牌到无同名且允许放置的判定区。重验后搬运，宝物随附储牌，延时牌保留来源，派发入区事件。"],
    ],
  },
  {
    id:"beige", name:"悲歌", trigger:"带 slash 的伤害实际结算后，逐持有者排队",
    guard:"轮到时仍有技能，自己和受伤者均存活，至少一张手牌或装备。",
    cost:"可拒绝，接受须弃一张。", target:"受伤者判定，部分结果作用于仍未死亡的伤害来源。",
    read:"d.slash d.source d.target p.life p.hand p.equipment", write:"p.hand p.equipment p.hp p.faceDown g.discardPile g.resolving",
    steps:[
      ["reactions.wounded maneuvers.maneuver","maneuver.悲歌 logSkill discard judgeStart","chooseCard discard judge","按一次伤害开一次窗口。弃牌后才由受伤者判定，保留可空来源。"],
      ["judge.judgeResult reactions.reaction","judgeResult heal draw ability.强制弃牌 ability.翻面","face heal draw discard flip","红桃令受伤者回复 1，方块令其摸 2，梅花令来源逐张弃至两张或无牌，黑桃令来源翻面。来源无效仅取消后两种结果。"],
    ],
  },
  {
    id:"duanchang", name:"断肠", trigger:"实验桌自己死亡，清区之前",
    guard:"归属的击杀者非空且非自己，未死亡、未被断肠。",
    cost:"强制。", target:"击杀者。",
    read:"p.life p.silenced p.general g.transfers", write:"p.silenced p.strategy p.breaches p.rage p.resent g.deaths g.camp g.masks",
    steps:[
      ["identity.fall maneuvers.silence masks.dropMask defiance.withdrawScars weather.clearSky camp.releaseCamp","-","death expire pile","依次撤下化身、移除创、清天气、释放营，再清军略、狂暴及无前、缠怨。"],
      ["maneuvers.silence seizure.returnSkill loadout.muted loadout.publicSkills","-","suppress grant record","置永久 silenced。原将带夺锐则归还借技，登记死亡及当前转移账边界。保留体力、阵营、装备及 spent 履历。"],
    ],
  },
  {
    id:"tuntian", name:"屯田", trigger:"实验桌回合外失去手牌或装备，以及计算自己到他人的距离",
    guard:"失牌时存活。同步一批支付只在首张开窗，缔盟交换有单独入口。",
    cost:"判定可拒绝，距离修正自动。", target:"自己判定，计算由自己出发的距离。",
    read:"t.seat p.life p.fields p.hand p.equipment g.resolving", write:"p.fields g.resolving g.discardPile",
    steps:[
      ["zones.detach zones.offTurnLoss payment.exchange awakening.legacy","legacy.屯田 logSkill judgeStart","listen decide judge","失去首张手牌或装备时排队，移出田本身不会触发。缔盟按交换前是否有手牌处理。"],
      ["judge.judgeResult","judgeResult settle","face pile","非红桃且判定牌仍在处理区才移入田。未移入者走普通判定收束。"],
      ["rules.distances","-","distance count","查询后扣除田数，若本次费用含田先从计数扣一，距离下限 1。"],
    ],
  },
  {
    id:"zaoxian", name:"凿险", trigger:"实验桌准备阶段入口",
    guard:"未发动，田至少三张。入队与执行时都查 unlock。",
    cost:"强制，减 1 体力上限，不移除田。", target:"自己。",
    read:"p.spent p.fields g.transfers", write:"g.thresholds p.spent p.maxHp p.hp",
    steps:[
      ["awakening.legacyPhase awakening.eligible awakening.legacy deposits.threshold loadout.learned","legacy.凿险 loseMaxHp","check awaken record grant loseMaxHp","记转移账前缀长度作三田证据，写入 spent 即派生急袭，再排降低上限。"],
    ],
  },
  {
    id:"jixi", name:"急袭", trigger:"凿险后，实验桌出牌枚举",
    guard:"learned 成立且有田，可为顺手牵羊找到合法目标。",
    cost:"每次支付自己的一张田，无额外次数标记。", target:"按支付后距离和顺手牵羊可取区域过滤的其他角色。",
    read:"p.spent p.fields p.life p.hand p.equipment p.delays", write:"p.fields p.hand p.equipment p.delays g.resolving g.rng",
    steps:[
      ["loadout.learned rules.materials rules.distances rules.targets","-","grant convert distance target","逐张田建立顺手牵羊，试算时扣掉将花费的那张，走通用目标合法性。"],
      ["use.commit zones.detach use.zoneOptions","target validate apply take","pay play counter take","离开田前播报，走正常锦囊无懈链。生效后可盲取手牌或指定允许的场上牌。"],
    ],
  },
  {
    id:"zhiji", name:"志继", trigger:"实验桌准备阶段入口",
    guard:"未觉醒且空手，执行时重查。",
    cost:"强制，领奖后降低 1 体力上限。", target:"自己。",
    read:"p.hand p.spent p.hp p.maxHp", write:"p.spent p.hand p.hp p.maxHp",
    steps:[
      ["awakening.legacyPhase awakening.eligible awakening.legacy loadout.learned","legacy.志继 draw heal loseMaxHp","awaken grant option draw heal loseMaxHp","先登记志继派生观星。可摸 2 或受伤时回复 1，再减上限。准备阶段主体随后可检查新获得的观星。"],
    ],
  },
  {
    id:"reguanxing", name:"观星", trigger:"志继派生，准备阶段主体及满足条件的结束阶段入口",
    guard:"准备主体有观星。结束阶段须为 learned 版本且本回合有尽置底。",
    cost:"两次均可拒绝。", target:"自己私看牌堆顶。",
    read:"p.spent p.life t.flags t.phase g.drawPile", write:"g.drawPile g.resolving t.flags",
    steps:[
      ["game.phaseBody skills.skill skills.stars vm.rule","skill logSkill stars","decide private reserve reorder","按 survey，存活少于四人看 3 张，否则看 5 张，耗尽则止。逐张选牌指定顶或底，完成后成组归位。"],
      ["skills.stars awakening.legacyPhase awakening.legacy","legacy.观星 skill stars","mark check continue","准备阶段实际放底至少一张且顶为空才记尽置底。结束阶段复查习得后再开观星，第二次没有重复标记。"],
    ],
  },
  {
    id:"jiang", name:"激昂", trigger:"实验桌提交有目标的决斗或红色单体杀",
    guard:"杀的 aim 为 other，有至少一张材料且按使用者修正后全红。决斗无颜色条件。",
    cost:"各自独立选择，可放弃。", target:"持有技能的使用者和非使用者目标各自摸牌。",
    read:"u.actor u.card u.materials p.life g.rules", write:"p.hand g.stack",
    steps:[
      ["use.commit awakening.fervor filters.printed awakening.legacy","legacy.激昂 logSkill draw","face target decide draw","逐目标压栈，再为使用者压一次。使用者先选，目标按逆压栈顺序选，每次接受摸 1，不等命中。"],
    ],
  },
  {
    id:"hunzi", name:"魂姿", trigger:"实验桌准备阶段入口",
    guard:"未发动，体力恰好为 1，执行重查。",
    cost:"强制，减 1 体力上限。", target:"自己，随后的英魂可选一名他人。",
    read:"p.hp p.spent p.maxHp", write:"p.spent p.maxHp p.hp g.stack",
    steps:[
      ["awakening.legacyPhase awakening.eligible awakening.legacy loadout.learned","legacy.魂姿 loseMaxHp ability.英魂","awaken grant loseMaxHp continue","登记魂姿，同时派生英姿和英魂。先降上限，再单独排的英魂按降后已损体力结算。以后准备阶段由通用英魂入口处理。"],
    ],
  },
  {
    id:"reyingzi", name:"英姿", trigger:"魂姿派生，实验桌计算基础摸牌数与手牌上限",
    guard:"spent 有魂姿且未 muted。庸肆上限分支优先。",
    cost:"强制，无额外支付。", target:"自己。",
    read:"p.spent p.silenced p.resent p.hp p.maxHp t.flags g.scenario", write:"-",
    steps:[
      ["loadout.suppressed events.openingDraw core.drawCount","-","grant drawCount","训练摸牌基值叠加 1，与营和橘分别计算。直接替换摸牌且不读取该基值的分支不会多摸。"],
      ["filters.extendedLimit rules.turnLimit","-","limit","以体力上限代替当前体力传给 clanLimit，继续叠加其他修正。魂姿版英姿例外保留于压制期间。"],
    ],
  },
  {
    id:"zhiba", name:"制霸", trigger:"实验桌其他吴势力角色出牌阶段主动，每回合一次",
    guard:"发起人及持有制霸的其他主将都有手牌，本回合无制霸标记。",
    cost:"发起即用次数，主将发动过魂姿可拒绝。拼点双方各付一张手牌。", target:"首位符合条件的主将。",
    read:"p.spent p.hand p.general t.flags g.scenario", write:"t.flags p.hand g.discardPile g.clashes",
    steps:[
      ["actions.activeTalents awakening.challengeLord actions.startTalent awakening.legacy","logSkill flag legacy.制霸","mode check mark decide","发起者播报并置旗再问主将。未觉醒直接拼点，拒绝不回退次数。"],
      ["actions.compareCards payment.payment","ability.比点 payment","private compare pay","复验双方存活、手牌及谦节。依次密选后共同亮牌，用修正点数比较，两边同步扣牌。"],
      ["awakening.legacy actions.runTalent","legacy.纳牌 logSkill ability.拾取","decide gain","发起者未严格胜出（含平局）才由主将决定是否收回仍在弃牌堆的两张拼点牌，逐张检查。"],
    ],
  },
  {
    id:"xiangle", name:"享乐", trigger:"实验桌成为单体杀目标，目标开始处理",
    guard:"有享乐，使用者存活，本次 use 尚未 taxed。",
    cost:"强制提出。杀的使用者弃一张手牌或装备中的基本牌，或让该目标结算结束。", target:"当前杀的使用者及本目标。",
    read:"u.taxed u.actor p.life p.hand p.equipment", write:"u.taxed p.hand p.equipment g.discardPile g.stack",
    steps:[
      ["use.beginTarget awakening.indulge","target discard time","pay discard continue cancel","先播报，有费用才问。支付后以 taxed=true 重入 target。拒绝或无牌直接排使用结算结束时，不开闪。"],
    ],
  },
  {
    id:"fangquan", name:"放权", trigger:"出牌阶段未检查前及本人回合收尾",
    guard:"出牌阶段尚未跳过，优先替代未接管。收尾须有放权标记和手牌。",
    cost:"可正常出牌。选择跳过后，仍可不支付后续的一张手牌。", target:"一名其他存活者。",
    read:"t.skipped t.flags p.hand p.life", write:"t.skipped t.flags p.hand g.discardPile g.stack",
    steps:[
      ["game.enter awakening.skipPlay","phase logSkill flag skip","decide skip mark continue","接受则记放权并跳出牌。两个回答均以 checked 重入本阶段一次。"],
      ["game.begin awakening.legacy","legacy.放权 discard extraTurn","chooseCard chooseSeat discard extraTurn","回合开始预排尾部检查，轮到时再核标记和手牌。确认才先弃指定手牌再插入所选人的额外回合，跳过出牌本身不会自动给回合。"],
    ],
  },
  {
    id:"ruoyu", name:"若愚", trigger:"实验桌准备阶段入口",
    guard:"自己是主将，未发动，体力不高于任何其他存活者，平局可触发，结算重验。",
    cost:"强制。", target:"自己。",
    read:"p.hp p.life p.spent g.scenario", write:"p.spent p.maxHp p.hp",
    steps:[
      ["awakening.legacyPhase awakening.eligible awakening.legacy health.grow loadout.learned","legacy.若愚 heal","mode awaken grant gainMaxHp heal","先写 spent 获得激将，直接增加 1 体力上限并发事件，再排回复 1。"],
    ],
  },
  {
    id:"rejijiang", name:"激将", trigger:"若愚派生，主动或响应求杀，另监听其他蜀将回合外用杀或打出杀",
    guard:"求杀沿用主将激将。额外摸牌仅限 learned 主将，蜀将非当前回合座，本回合未记援军。",
    cost:"求杀由答应的蜀将付材料，额外奖励由提供杀者选择。", target:"求杀按原目标，奖励由主将摸牌。",
    read:"p.spent p.general p.life t.seat t.flags g.scenario", write:"t.flags p.hand g.resolving t.attacks",
    steps:[
      ["rules.activeSkills rules.assistants responses.requestHelp responses.answer responses.resolveReply","selectSkill request assist resolveReply helped","grant respond pay slash","继承 jijiang 的主动、借刀、决斗和南蛮求助链，叫过后全拒不重复求助。"],
      ["use.commit responses.answer awakening.seekAid awakening.legacy","legacy.激将 logSkill flag draw","listen decide mark draw","单体杀提交查实际付款者，响应杀也检查。结算再看主将存活且未置旗，蜀将接受才记援军并令主将摸 1，拒绝保留机会。"],
    ],
  },
];
