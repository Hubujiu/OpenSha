export const talents = [
  {
    id:"luanwu", name:"乱武", trigger:"自己出牌阶段主动限定",
    guard:"实验桌持有者未消耗，至少一名其他存活者。", cost:"可不发动，接受写永久消耗键。", target:"从自己下家起的全部其他未死亡座位。",
    read:"p.life p.spent p.hand p.equipment", write:"p.spent p.hp p.hand g.stack g.resolving",
    steps:[
      ["actions.activeTalents actions.startTalent actions.runTalent","ability.乱武 logSkill ability.消耗 ability.近攻","decide awaken continue","确认后播报、消耗，再按座次逐人执行近攻，各自结算完才轮到下一人。"],
      ["actions.forceSlash rules.responses rules.threatens","launch loseHp","distance range slash loseHp","先算当前最近距离，再从同距且可决斗者中按 borrow 响应与支付后范围枚举杀。可使用一张或失去 1 体力，无选项强制失去 1。"],
    ],
  },
  {
    id:"jushou", name:"据守", trigger:"实验桌自己结束阶段入口",
    guard:"拥有据守，轮到执行时未死亡。", cost:"可放弃，接受后翻面。", target:"自己。",
    read:"p.life p.faceDown t.phase", write:"p.hand p.faceDown",
    steps:[
      ["reactions.specialPhase reactions.reaction","ability.据守 logSkill draw ability.翻面","decide draw flip","选择发动后播报、摸 3，随后切换 faceDown 并发 flip。使用通用实验桌任务，和 1990 版的两个 pilot 阶段分开。"],
    ],
  },
  {
    id:"benghuai", name:"崩坏", trigger:"实验桌自己结束阶段入口",
    guard:"至少一名其他存活角色的体力严格低于自己。",
    cost:"满足即强制二选一。", target:"自己。",
    read:"p.hp p.life t.phase", write:"p.hp p.maxHp p.life",
    steps:[
      ["reactions.specialPhase reactions.reaction damage.lose","ability.崩坏 loseHp loseMaxHp","count option loseHp loseMaxHp","结算时比较体力，有更低者即播报并选择失去 1 体力或减 1 上限。继续走体力及濒死检查。"],
    ],
  },
  {
    id:"baonue", name:"暴虐", trigger:"其他群势力角色实际造成伤害后，每次一问",
    guard:"实验桌主将拥有暴虐，来源非空、与主将不同且势力为群，主将仍存活受伤。",
    cost:"由伤害来源选择是否判定。", target:"来源判定，主将可能回复。",
    read:"g.scenario d.source p.general p.life p.hp p.maxHp", write:"p.hp g.resolving g.discardPile",
    steps:[
      ["reactions.wounded reactions.reaction","ability.暴虐 logSkill judgeStart","mode decide judge","以来源为 actor、主将为 judge.source 启动，按伤害次数询问，与伤害量无关。"],
      ["judge.judgeResult","judgeResult settle heal","face heal","最终判定为黑桃才在收束判定牌后让主将回复 1。"],
    ],
  },
  {
    id:"gzyinghun", name:"英魂", trigger:"实验桌自己准备阶段，含魂姿后习得",
    guard:"当前损失体力 X≥1，存在其他存活者。",
    cost:"可放弃，无需主动支付。", target:"一名其他存活者。",
    read:"p.hp p.maxHp p.life p.spent", write:"p.hand p.equipment g.discardPile",
    steps:[
      ["reactions.specialPhase reactions.reaction","ability.英魂 logSkill draw","chooseSeat option draw","按目标列摸 X 弃 1 和摸 1 弃 X。X=1 时合并。摸牌在弃牌前。"],
      ["reactions.reaction","ability.强制弃牌 discard","private chooseCard discard continue","由目标每次选一张手牌或装备弃掉，重新计算候选，次数用尽或无牌停止。"],
    ],
  },
  {
    id:"quhu", name:"驱虎", trigger:"实验桌自己出牌阶段主动，本回合一次",
    guard:"双方有手牌，拼点对象存活、体力严格较高且无谦节。",
    cost:"可取消选择，选定后双方各拼一张。", target:"一名其他人，胜后若该人攻击范围内有其他人，必须指定其中之一，含技能主人。",
    read:"p.hp p.hand p.life p.equipment t.flags", write:"t.flags p.hand g.discardPile p.hp g.clashes",
    steps:[
      ["actions.activeTalents actions.legalDuel actions.runTalent actions.compareCards","ability.驱虎 flag logSkill ability.比点 payment","chooseSeat private compare pay","指定才记已用。先本人后目标密选，二者提交才公开，按各自 printed 比点，结算双方支付后再处理结果。"],
      ["actions.compareCards actions.runTalent rules.threatens","ability.引虎 damage","range chooseSeat damage","自己未严格胜则对方对自己造成 1 点普通伤害。胜时由自己在其范围中选受伤者，由对方造成 1 点。无合法对象不产生伤害。"],
    ],
  },
  {
    id:"jieming", name:"节命", trigger:"自己实际受伤，每点一次",
    guard:"受伤者有技能且执行时未死。无需伤害来源。",
    cost:"可逐点拒绝。", target:"任一存活者，包括本人，可重复同一人。",
    read:"p.life p.maxHp p.hand", write:"p.hand g.stack",
    steps:[
      ["reactions.wounded reactions.reaction reactions.refill","ability.节命 logSkill draw","count chooseSeat draw continue","left 取实际伤害，每次先保留余点。选定后按 max(0,min(5,目标上限)−目标手牌数) 摸牌。额度为零也可选，下一次重算。"],
    ],
  },
  {
    id:"xinkuanggu", name:"狂骨", trigger:"自己造成实际伤害，每点一个机会",
    guard:"来源有狂骨，受伤时到受伤者距离≤1，代码允许自伤。", cost:"可逐点拒绝。", target:"自己。",
    read:"d.source d.target p.hp p.maxHp p.life", write:"p.hp p.hand g.stack",
    steps:[
      ["damage.damage reactions.wounded rules.distance","ability.狂骨","distance count","确认伤害时检查距离，以实际伤害数建立 left，不要求使用杀。"],
      ["reactions.reaction","ability.狂骨 logSkill draw heal","continue option draw heal","每点可摸 1，有伤也可回复 1。先留余点，下一次按最新体力再决定可否回复。"],
    ],
  },
  {
    id:"qimou", name:"奇谋", trigger:"自己出牌阶段主动限定",
    guard:"当前体力为正，技能有效且未消耗。", cost:"可取消或选 1 至当前 hp 的整数 X，失去 X 点体力。", target:"自己本回合的出向距离与杀额度。",
    read:"p.hp p.spent t.seat t.flags", write:"p.spent p.hp p.life t.flags",
    steps:[
      ["actions.activeTalents actions.runTalent vm.rule","ability.奇谋 logSkill ability.消耗 loseHp ability.负伤","option awaken loseHp","按 maySpend 列费用。先永久消耗，再失去体力，允许失到零，先处理救援。未死且仍为回合座才写 X 个奇谋标记。"],
      ["filters.bonusRange filters.extendedAttack rules.distances events.attackBudget","-","distance quota expire","按当前标记数从自己到他人的距离减 X，最小 1。杀次数上限加 X，换回合失效。"],
    ],
  },
  {
    id:"retianxiang", name:"天香", trigger:"首次 applyDamage 处理自己的伤害前",
    guard:"存活、有天香、原伤害值非零，有有效红桃手牌与其他存活者。",
    cost:"拒绝承受原伤害，接受弃一张有效红桃手牌，红颜可改变资格。", target:"一名其他存活者。",
    read:"p.life p.hand d.damage d.source g.discardPile", write:"p.hand p.hp g.discardPile g.stack",
    steps:[
      ["effects.resolveEffect reactions.transferWound filters.printed","applyDamage logSkill discard ability.转移","face chooseSeat discard prevent","列出每张红桃与目标的组合。承受则原 hit 带 accepted 续算。接受则弃牌并消去原伤害，在目标仍存活时由自己选分支。"],
      ["reactions.reaction","damage ability.息伤","redirect damage draw","伤害路线固定由原来源对目标造成 1 点普通伤害，后续目标未死按 min(5,当时损失体力) 摸牌。"],
      ["reactions.reaction","loseHp ability.拾取","loseHp gain","另一条令目标失去 1 体力，再由目标取得仍在弃牌堆的那张费用牌。"],
    ],
  },
  {
    id:"releiji", name:"雷击", trigger:"打出有效闪，或八卦阵判红",
    guard:"持有雷击，有其他存活者。",
    cost:"可不指定目标。", target:"一名其他存活者进行判定。",
    read:"p.life g.resolving p.hp", write:"p.hp g.resolving g.discardPile p.linked",
    steps:[
      ["responses.answer judge.judgeResult reactions.lightning reactions.reaction","ability.雷击 logSkill judgeStart","respond chooseSeat judge","包括转化闪。判定使用目标为 actor，雷击持有者为 source，沿改判链。"],
      ["judge.judgeResult","judgeResult settle heal damage","face heal damage link","最终红色无后续。黑桃造成 2 点雷电伤害，梅花先令技能主人回复 1 再造成 1 点雷电伤害。均允许传播。"],
    ],
  },
  {
    id:"huangtian", name:"黄天", trigger:"其他群势力角色自己的出牌阶段主动",
    guard:"当前座为群且未记黄天，有手牌原名闪或闪电，其他存活座中有具黄天的实验桌主将。",
    cost:"当前座可取消或给出一张符合名称的手牌。", target:"具有黄天的主将。",
    read:"g.scenario p.general p.hand t.flags", write:"p.hand t.flags g.transfers",
    steps:[
      ["actions.activeTalents actions.recipient actions.offerings actions.runTalent","ability.黄天 logSkill flag gift","mode chooseCard give mark","由供牌者操作和播报，选定才写本回合已用，经 gift 交付，可触发急援。主将无需答复。"],
    ],
  },
  {
    id:"tianyi", name:"天义", trigger:"实验桌自己出牌阶段主动，本回合一次",
    guard:"双方均有手牌，目标存活且无谦节。",
    cost:"可取消，接受双方各支付一张手牌。", target:"一名其他存活者，后续影响自己的杀。",
    read:"p.hand p.life t.flags", write:"p.hand t.flags g.discardPile g.clashes",
    steps:[
      ["actions.activeTalents actions.runTalent actions.compareCards","ability.天义 logSkill flag ability.比点 payment","mark private compare pay","选定即记已用，双方依次密选再公开，按有效点数严格大于才赢。支付两张后写天义胜或天义败，平点记败。"],
      ["filters.extendedAttack filters.longShot rules.targetLimit rules.targets","-","quota range target suppress","胜后杀额度加一、解除攻击距离、通常可选两目标，方天画戟条件满足时仍为三。败后出牌选目标时不给单体杀目标，未从一般响应池删杀。"],
    ],
  },
  {
    id:"qiangxix", name:"强袭", trigger:"实验桌自己出牌阶段主动",
    guard:"本回合强袭目标标记少于两个，仍有未被标记的存活他人。",
    cost:"可弃一张手中或装备区武器，或失去 1 体力，也可放弃。", target:"本回合未强袭的另一人，不测攻击范围。",
    read:"t.flags p.hand p.equipment p.life", write:"t.flags p.hand p.equipment g.discardPile p.hp",
    steps:[
      ["actions.activeTalents actions.charged actions.runTalent","ability.强袭 logSkill flag discard loseHp damage","chooseSeat option pay loseHp damage","按每个合法目标展开全部武器及失体力选项。先播报并写目标键，再支付，费用反应完成后对其造成 1 点普通伤害。"],
    ],
  },
  {
    id:"xinliegong", name:"烈弓", trigger:"杀的距离检查及每个目标进入 beginTarget 时",
    guard:"本人存活有烈弓，本目标尚未 checkedBow。目标体力≥自己或目标手牌≤自己才问发动。",
    cost:"可放弃，无材料。", target:"本次杀的当前目标。",
    read:"p.hp p.hand u.checkedBow u.bonus", write:"u.checkedBow u.unanswerable u.bonus g.stack",
    steps:[
      ["filters.longShot rules.targets","-","range face","单实体攻击的距离不大于材料有效点数时额外允许。"],
      ["use.beginTarget reactions.bow","target logSkill","decide suppress damageValue","发动时以目标手牌不多于自己这一判断覆盖 unanswerable，含写回 false。目标体力不少于自己则 bonus 加 1，两项可同时满足。拒绝与发动都写 checkedBow 再进入目标处理。"],
    ],
  },
];
