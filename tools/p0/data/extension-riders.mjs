export const riders = [
  {
    id:"msgs-3521-classic/sk-3522", name:"马术", rules:[23522], trigger:"有向距离查询 @distance",
    guard:"身份场景校验所装 maPack，规则绑定本版技能，owner 是起点。",
    cost:"常驻查询，无消耗。", target:"自己到其他角色。",
    read:"g.rules p.general p.equipment p.life", write:"-",
    steps:[
      ["cards.maPack h207-binding.maRule rules.distances core.distanceQuery","-","distance","骑术规则按起点应用 add(−1)，与坐骑、支付后的距离共同夹取。宿主不再叠加独立的 maDistance。"],
    ],
  },
  {
    id:"msgs-3521-classic/sk-3523", name:"铁骑", trigger:"杀指定目标后，时点 4 按每次使用 ID 和目标各问一次",
    guard:"h207.rider 绑定，明置存活且未失效、未受 pressure，目标为存活他人，无待决谋弈，ID 及 revision 有效。",
    cost:"可放弃，放弃仍记 seen。接受后双方各密选 raid 或 draw。", target:"当前这一个杀目标。",
    read:"g.h207 u.h207Id u.target p.pressure p.life g.revision", write:"g.h207 p.mountedSilence g.stack u.unanswerable p.hand p.equipment g.rng",
    steps:[
      ["use.commit h207.onTiming h207.resolveH207 msgs-3521.openTieqi h207.replaceTarget","time h207.offer target","listen decide suppress record","先记目标。接受时使目标本回合受 mountedSilence，替换对应待结算 target 为不可响应，然后进入谋弈。"],
      ["h207.resolveH207 h207.planMenu msgs-3521.tieqiChoices msgs-3521.pickTieqi","h207.plan","private option draw","攻方先答，结果尚无 event 时切到 pending.target 私选防备。同策为 blocked，异策按攻方选择。draw 立即摸 2，raid 进入取牌。即使被防住也保留两项限制。"],
      ["msgs-3521.tieqiLoot msgs-3521.takeTieqi use.zoneOptions","h207.loot take","chooseCard random take","有合法选项时必须选择，按 canGain 同步取一张指定装备或随机手牌，不含判定牌。没有选项直接清 pending。"],
      ["use.applyCard loadout.suppressed msgs-3521.finishTieqi h207.startH207","hit time","slash suppress expire","该目标直接进入 hit。时点 11 清本次攻击记录，目标的非锁定技过滤持续至下次 begin 清除 mountedSilence。"],
    ],
  },
  {
    id:"msgs-3525-classic/sk-3527", name:"烈弓", trigger:"出牌及响应材料枚举，使用时、成为目标后记录花色，单目标杀指定目标后可发动",
    guard:"材料替换看版本与空武器栏。记录及发动另要求 h207.bow 有效、明置存活、无 pressure 或失效。判定用牌不记入。",
    cost:"发动可放弃，消耗该次使用机会，保留未发动的累计花色。", target:"自己使用的杀唯一指定的存活他人。",
    read:"p.equipment g.h207 u.actor u.target u.chosen u.materials u.h207Id g.drawPile", write:"g.h207 u.bonus g.stack g.drawPile g.resolving g.discardPile",
    steps:[
      ["rules.materials rules.responses rules.playChoices","-","face convert","无武器时手牌及存牌中的火杀、雷杀在合法性查询前按普通杀构造。"],
      ["h207.onTiming msgs-3525.recordLiegong msgs-3525.suitOf","time","record face","时点 1 记自己使用，时点 5 记他人指定自己。仅单实体按使用者 printed 取花色并去重，当前杀在发动前已记录。"],
      ["h207.resolveH207 msgs-3525.openLiegong h207.replaceTarget","h207.offer target","decide reserve reveal damageValue","接受后按 ID 与目标快照 S。先取并展示至多 max(0, |S|−1) 张再统一结算，原始牌面花色在 S 内的每张使本目标 bonus 加 1。"],
      ["rules.responses msgs-3525.liegongBlocked msgs-3525.finishLiegong","time","respond suppress expire","evade 排除单材料有效花色命中快照的响应。已发动的使用在时点 11 清 active 项与累计花色，即使未命中也清。"],
    ],
  },
  {
    id:"msgs-3602-classic/sk-3609", name:"郡兵", trigger:"任意角色结束阶段主体中，前序处理没开询问时",
    guard:"当前座存活，手牌少于两张，本回合未触发，存在有效司马朗。",
    cost:"由结束阶段角色决定是否接受。", target:"当前座及首个有效持有者，可为一人。",
    read:"t.seat t.phase t.flags p.hand p.life g.sequence", write:"t.flags p.hand p.equipment g.stack",
    steps:[
      ["game.phaseBody sima-pilot.offerJun msgs-3602.junOwner msgs-3602.junbing","phaseBody sima.accept","decide draw mark","同意后写标记并由当前座摸 1。自己是持有者或摸后无手牌则结束。"],
      ["msgs-3602.junbing payment.pay payment.payment effects.resolveEffect","gift payment","private give pay continue","在摸牌反应下方插入两步。先把摸后快照中的全部手牌交给司马朗，再由司马朗私选等量手牌或装备交回。"],
    ],
  },
  {
    id:"msgs-3602-classic/sk-3610", name:"去疾", trigger:"自己出牌阶段主动，阶段一次",
    guard:"司马朗受伤，X=体力上限−当前体力，能自弃的手牌和装备至少 X 张。",
    cost:"恰好弃 X 张不同牌。确认前可放弃，有黑色还要失去 1 点体力。", target:"1 至 X 名不同的存活伤者，可含自己。",
    read:"p.hp p.maxHp p.hand p.equipment t.phase t.flags g.sequence", write:"t.flags p.hand p.equipment g.discardPile p.hp",
    steps:[
      ["rules.activeSkills sima-pilot.offerQu sima-pilot.simaStep msgs-3602.medicines","selectSkill sima.select","private chooseCard chooseSeat","先选足 X 张，再逐个选目标。至少一人可确认，到 X 人时只能确认或放弃。"],
      ["msgs-3602.patients msgs-3602.quji payment.payment","sima.confirm payment heal loseHp","pay heal loseHp","复核事件序号、牌池与目标，按实体原色判黑。一次支付后从自己起按座序各回复 1，任何黑牌都只在最后失去 1 点体力。"],
    ],
  },
  {
    id:"msgs-3833-classic/sk-3845", name:"伪溃", trigger:"自己出牌阶段主动，阶段一次",
    guard:"有效 SP 曹仁，目标有手牌，支付时栈顶是 resume，无其他 feint3833。",
    cost:"选择前可放弃，确认后失去 1 点体力。", target:"另一名存活角色。",
    read:"t.seat t.number t.phase t.flags g.stack p.life p.hand g.revision", write:"t.flags g.feint3833 p.hp g.stack p.hand g.discardPile",
    steps:[
      ["rules.activeSkills cao-pilot.feintMenu cao-pilot.feintTargets msgs-3833.beginFeint damage.lose","selectSkill cao.pay loseHp","chooseSeat loseHp record","保存双方、回合、栈深并同步失去体力。先结算救援等连带结果。"],
      ["game.advance cao-pilot.caoWindow msgs-3833.feintHand","resume","continue private","回到相同 resume 深度且双方存活才私看目标最新手牌，无牌清待办。有实体闪时只提供用杀，否则按手牌给出弃牌项。"],
      ["msgs-3833.finishFeint rules.distances use.commit","cao.slash cao.discard","distance slash discard expire","有闪则本回合从自己到目标距离固定为 1，通过 @canUse 和 forbidden 后使用无材料杀。无闪则复核 canTake 并弃所选手牌。两路清待办。"],
    ],
  },
  {
    id:"msgs-3833-classic/sk-3848", name:"励战", trigger:"自己的结束阶段主体出栈前",
    guard:"有效 SP 曹仁，阶段未跳过，尚未处理且场上有伤者。",
    cost:"可放弃，无需支付牌。", target:"任意数量不同的存活伤者，包括自己。",
    read:"g.stack t.phase t.skipped t.flags p.hp p.maxHp p.life", write:"t.flags g.stack p.hand",
    steps:[
      ["game.advance cao-pilot.caoWindow cao-pilot.caoStep","phaseBody cao.select","chooseSeat","逐个追加，已有目标才可确认。放弃转换为空名单确认。"],
      ["msgs-3833.rally","cao.confirm draw","mark draw continue","验证原阶段和全名单，空名单也写处理标记。非空则从自己起按座序各摸 1，原 phaseBody 保留。"],
    ],
  },
  {
    id:"msgs-3807-classic/sk-3808", name:"陈情", trigger:"每个新的濒死事件与栈顶 rescue 匹配时，每轮最多确认发动一次",
    guard:"SP 蔡文姬未死亡且明置，有技能，无 pending，未拒绝过该事件，本轮未发动。可以自己濒死。",
    cost:"可放弃。受托者摸 4 后须弃 min(4, 可弃数) 张手牌或装备。", target:"除自己和濒死者外的一名存活者协助当前濒死者。",
    read:"t.round t.number g.events g.stack p.life p.hand p.equipment g.cai", write:"g.cai g.stack p.hand p.equipment g.discardPile p.hp",
    steps:[
      ["game.advance cai-pilot.askCai msgs-3807.chenqing","rescue cai.choose","chooseSeat mark draw","放弃只记本次 dying 序号，同轮新濒死事件仍可再问。确认才消耗轮次，绑定受托者、濒死者与救援栈深，受托者摸 4。"],
      ["cai-pilot.caiStep msgs-3807.costs3807 msgs-3807.discard3807 payment.payment","cai.pay payment","private pay discard face","摸牌反应后由协助者逐张选。复核回合、栈深、救援目标和全组实体，按该人 printed 判是否四种花色，然后同步支付。"],
      ["msgs-3807.discard3807 rules.responses use.commit","-","check convert play dying","仅四色全异、目标仍濒死、允许救援且响应合法时，受托者以首张弃牌作展示锚点使用无材料桃，否则止于弃牌。"],
    ],
  },
  {
    id:"msgs-3807-classic/sk-3809", name:"默识", trigger:"自己出牌阶段每次公开用牌后记录，结束阶段主体可依次再使用",
    guard:"同回合有记忆，当前持有者存活，手牌未锁，无陈情待办，后续每次须回到相同栈深。",
    cost:"每次使用一张自己的当前手牌。无合法声明或放弃则不继续。", target:"按所记牌名重新枚举合法目标及额外目标。",
    read:"g.events g.cai g.stack t.phase t.number t.lockedHand t.attacks p.hand", write:"g.cai g.stack p.hand g.resolving",
    steps:[
      ["use.commit cai-pilot.recordCai msgs-3807.remember3807","-","listen record","按 play 序号记前两张基本或普通锦囊的有效名称，允许重名，不保存原实体或目标。"],
      ["game.phaseBody cai-pilot.caiStep msgs-3807.moshiChoices rules.declarations","phaseBody cai.recall","chooseCard target convert quota","结束阶段无前置询问时，从第一项开始。仅查询副本置 attacks=0，仍检查距离、目标和声明。"],
      ["cai-pilot.caiStep msgs-3807.moshi use.commit","cai.commit cai.recall","check play continue","校验前一 revision 的动作，按当前局面重算同一声明，递增 next 并以非主动方式用牌。第一次成功后把第二次询问插到该次结算下方。"],
    ],
  },
  {
    id:"msgs-2200-classic/sk-2201", name:"马术", rules:[22201], trigger:"有向距离查询 @distance",
    guard:"SP 庞德的 pangPack 绑定当前技能键，查询 actor 是 owner。",
    cost:"常驻无费用。", target:"自己的出向距离，不改反向。",
    read:"g.rules p.general p.life p.equipment", write:"-",
    steps:[
      ["cards.pangPack msgs-2200.riding rules.distances core.distanceQuery","-","distance","计算基础距离后通过规则 22201 加 −1 并夹取，攻击范围查询和决死目标共用该距离。"],
    ],
  },
  {
    id:"msgs-2200-classic/sk-2202", name:"决死", trigger:"自己出牌阶段主动，无本阶段次数标记",
    guard:"有效 SP 庞德，存在实体杀手牌和攻击范围内有手牌或装备的另一名存活者。",
    cost:"先弃手牌中的杀、火杀或雷杀，再令对方必须弃一张手牌或装备。选目标前可放弃。", target:"所选他人。",
    read:"p.hand p.equipment p.hp p.life t.phase", write:"p.hand p.equipment g.discardPile g.stack",
    steps:[
      ["rules.activeSkills pang-pilot.pangOptions msgs-2200.options2200 pang-pilot.pangMenu","selectSkill deathChoice","range chooseCard chooseSeat","先选杀，重新按 threatens 范围列目标。确认后先支付己方弃牌，再回到 paid 续体。"],
      ["pang-pilot.resolvePang msgs-2200.outcome2200 rules.canDuel use.commit","discard deathChoice","pay discard duel play","目标仍有牌则自选弃一张，弃牌及反应完成才比较。无应弃牌、弃的是杀、自己体力较高、自己不存活或目标不能决斗均不发动决斗。其余以已弃的杀为展示锚点，对目标使用无材料决斗。"],
    ],
  },
  {
    id:"msgs-13237-classic/sk-13244", name:"怃戎", trigger:"自己出牌阶段主动，阶段一次",
    guard:"有效界张嶷且有其他存活者。每次推进重验主人、目标和使用标记。",
    cost:"目标及命令均可放弃。命令锁定后对方必须回答。", target:"一名其他存活者，无距离要求。",
    read:"p.life p.hand p.equipment p.delays t.flags t.phase g.rongSkips", write:"t.flags g.rongResult g.rongSkips t.skipped p.hp p.hand p.equipment p.delays g.rng",
    steps:[
      ["rong.rongReady rong.rongMenu rong.resolveRong","selectSkill rong","chooseSeat private option mark","主人密选镇压或安抚，目标密选反抗或归顺。答案齐全才结算、写分支与阶段标记。"],
      ["wurong.wurong rong.resolveRong","damage draw","damage draw","反抗时，镇压由自己对目标造成 1 点普通伤害，安抚令自己受 1 点无来源普通伤害，随后自己摸 1。"],
      ["wurong.wurong payment.payment","payment gift","take random pay give","镇压遇归顺，有牌才先取一张指定装备、判定牌或随机手牌，然后给回 min(2, 自己现有手牌与装备数) 张。"],
      ["wurong.wurong wurong.skipDraw game.enter","payment gift phase","give skip expire","安抚遇归顺，目标手牌加装备足两张就交给主人两张，否则去重登记跳过目标下次摸牌阶段，进入该阶段即消费。"],
    ],
  },
  {
    id:"msgs-13237-classic/sk-13241", name:"矢志", trigger:"出牌与响应材料枚举时强制替换牌名",
    guard:"身份局界张嶷且 hp 恰为 1，原实体名为闪。材料路径直接按版本和体力判断。",
    cost:"无额外代价，实际使用才支付实体。", target:"自己的手牌或存牌，目标按杀重新判定。",
    read:"p.general p.hp p.hand p.storage g.scenario", write:"g.events",
    steps:[
      ["rules.materials wurong.shizhi rules.playChoices rules.responses","-","face convert slash respond","以杀替换原闪作为默认形态，后续转化也读取替换后的牌面。"],
      ["use.commit responses.answer rong.recordShizhi","-","announce","自己支付或打出单张原闪，未传 materials 且 as 为杀或火杀时才发矢志事件。"],
    ],
  },
];
