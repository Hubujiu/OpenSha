export const orders = [
  {
    id:"nzry_feijun", name:"飞军", trigger:"实验桌自己出牌阶段主动，每回合一次",
    guard:"有手牌或装备可付，且至少一人手牌数或装备数严格超过自己的对应支付后数量。",
    cost:"可放弃，选定后弃自己一张手牌或装备。", target:"一名符合所选比较类型的其他存活者。",
    read:"p.hand p.equipment p.raided t.flags p.life", write:"t.flags p.hand p.equipment g.discardPile p.raided",
    steps:[
      ["actions.activeTalents provisions.canRaid provisions.targets provisions.provision","provision.飞军 logSkill flag discard","count chooseCard chooseSeat mark discard","每张可付牌分别试算支付后的两区数量。手牌多和装备多可同时列为不同选项。先记次数并弃牌。"],
      ["provisions.provision","provision.索取 gift discard provision.兵略","option give discard continue","手牌多分支由对方交出一张手牌或装备，装备多分支由对方弃一件装备。结算时对方死亡或无候选只略过索取，仍有兵略后继。"],
    ],
  },
  {
    id:"nzry_binglve", name:"兵略", trigger:"自己飞军的索取步骤之后",
    guard:"自己存活且 raided 中没有该座位。",
    cost:"强制，跨回合每个目标只记一次。", target:"自己。",
    read:"p.raided p.life", write:"p.raided p.hand",
    steps:[
      ["provisions.provision","provision.兵略 draw","record check draw","先把首次目标追加到已袭名单，再查当前技能。仍有兵略才播报并摸 2，不以对方实际交牌为条件。"],
    ],
  },
  {
    id:"nzry_huaiju", name:"怀橘", trigger:"创建实验桌，计算摸牌基值及实际伤害前",
    guard:"持橘者有橘且场上仍有未死的怀橘持有者。",
    cost:"摸牌加成自动。正伤害时强制移去一个橘。", target:"任意持橘角色。",
    read:"p.oranges p.life d.damage g.scenario", write:"p.oranges g.tokens",
    steps:[
      ["game.createGame provisions.nourished events.openingDraw","-","count drawCount","开局怀橘者置 3 橘。持橘者阶段正常摸牌基值加 1，橘数不叠加。"],
      ["damage.damage provisions.protect tokens.noteFruit","applyDamage","prevent count record","伤害量仍为正时写吸收记录并减一橘，取消整笔伤害，直接流失体力不走此路径。"],
    ],
  },
  {
    id:"nzry_yili", name:"遗礼", trigger:"实验桌自己出牌阶段入口",
    guard:"有其他存活者。移橘分支要求自己有橘。",
    cost:"可拒绝。每次可转移一橘或失去 1 体力。", target:"一名其他存活者。",
    read:"p.life p.oranges p.hp", write:"p.hp p.life p.oranges g.tokens",
    steps:[
      ["provisions.provisionPhase provisions.provision tokens.noteFruit","provision.遗礼 logSkill provision.移橘","option chooseSeat count record","选择移橘则复验对象存活且自己有橘，记转移，同步自己减一对方加一。"],
      ["provisions.provision damage.lose tokens.noteFruit","provision.捐橘 loseHp provision.授橘","loseHp dying continue count record","失血路线先记待授予，再流失体力，含可能的救援。授橘时双方均存活才给目标加一，否则记取消。"],
    ],
  },
  {
    id:"nzry_zhenglun", name:"整论", trigger:"实验桌摸牌阶段进入前，优先于神速和巧变",
    guard:"本次未检查、未跳过，自己没有橘。",
    cost:"可正常摸牌，发动则跳过摸牌阶段。", target:"自己。",
    read:"p.oranges t.skipped", write:"p.oranges t.skipped g.tokens",
    steps:[
      ["game.enter maneuvers.beforePhase provisions.skipForFruit provisions.provision tokens.noteFruit","logSkill skip provision.整论 phase","decide skip count continue","接受则标记跳过、记账并置 1 橘。两种回答都以 checked 重入，发动分支随后按跳阶段处理。"],
    ],
  },
  {
    id:"drlt_zhengu", name:"镇骨", trigger:"实验桌自己结束阶段结约，自己本回合及目标下回合末各执行一次",
    guard:"选择其他存活者，均手时双方存活且发起者仍持有技能。",
    cost:"可不结约。生效时多出的手牌必须弃。", target:"一名他人，手牌调到 min(5,发起者当时手牌数)。",
    read:"t.number t.seat p.life p.orders p.hand", write:"p.orders p.hand g.discardPile",
    steps:[
      ["provisions.provisionPhase provisions.provision","provision.镇骨 logSkill provision.结约","chooseSeat record","按目标写入当前回合号并覆盖同目标旧约，不冻结当时手牌数。"],
      ["game.begin provisions.finishOrders provisions.provision payment.payment","closeOrders provision.均手 draw payment","count draw discard expire","每回合预排收尾检查，翻面跳过也结算。重新算 equalize，正差摸牌，负差仅弃手牌，零差无事。目标回合或发现目标失活时删除记录。"],
    ],
  },
  {
    id:"xinfu_zuilun", name:"罪论", trigger:"实验桌自己结束阶段入口",
    guard:"存活且仍有罪论。记录自己本回合实际造成伤害、没有弃牌事件、手牌并列最少或更少三项条件。",
    cost:"可放弃。三项全不满足时须与另一人各失去 1 体力。", target:"自己，处罚时另选一名其他存活者。",
    read:"t.harm t.threw p.hand p.life g.drawPile", write:"g.drawPile g.resolving p.hand p.hp",
    steps:[
      ["reactions.specialPhase inquiry.inquiry zones.emit damage.damage","inquiry.罪论 logSkill inquiry.察看","decide private reserve count","接受后取顶至多 3 张进处理区，按 investigate 令保留数等于达标项数与实取数的较小者。处罚单独检查三项全否。"],
      ["inquiry.inquiry skills.stars","inquiry.选牌 stars gain","chooseCard reorder gain","私选恰好规定数量，剩余全须保留时自动收齐。未保留的先自行排序全放顶，再逐张取得保留牌。"],
      ["inquiry.inquiry","inquiry.自责 loseHp","chooseSeat loseHp","三项全否时，有他人便必须指定，先自己后该人各流失 1。因牌堆耗尽而取零本身不触发。"],
    ],
  },
  {
    id:"xinfu_fuyin", name:"父荫", trigger:"每回合首次成为他人决斗或单体杀的目标，目标开始时",
    guard:"非自己用牌，首次，自己手牌数不大于使用者。",
    cost:"自动。首次即耗机会，手牌检验失败也消耗。", target:"当前目标自己。",
    read:"t.flags u.actor u.card p.hand", write:"t.flags",
    steps:[
      ["use.beginTarget inquiry.ward vm.rule","target","mark count cancel","先记录带座位的父荫标记，再以原 seen 与双方当下手牌数查 firstWard。成功播报免疫并返回，重入和转移不能重复取得首次机会。"],
    ],
  },
  {
    id:"drlt_yongsi", name:"庸肆", trigger:"实验桌摸牌阶段主体、出牌阶段离开及手牌上限",
    guard:"摸牌时未被涉猎接管。离场按本回合已造成实际伤害总量判定。",
    cost:"强制。", target:"自己。",
    read:"p.life p.general p.hp p.maxHp p.hand t.harm t.flags", write:"p.hand t.flags",
    steps:[
      ["economy.specialDraw","logSkill draw","mode count drawCount draw","取未死亡者的势力去重数直接摸牌，替代正常阶段摸牌数。"],
      ["game.transition game.resume authority.afterPlay damage.damage","logSkill draw","count draw mark","离开出牌时，零伤害只在不足时补至 min(体力,上限)。恰好 1 无附加处理，大于 1 记庸肆。"],
      ["filters.extendedLimit","-","limit","该回合记旗后上限优先取已损体力减止啼惩罚，最低 0，提前返回。"],
    ],
  },
  {
    id:"drlt_weidi", name:"伪帝", trigger:"实验桌自己弃牌阶段开始，通常弃牌前",
    guard:"主将持有伪帝，手牌数超出当时 turnLimit。",
    cost:"可随时停止，最多按入场超额数逐张交牌。", target:"每次选不同的其他存活群势力角色。",
    read:"g.scenario p.general p.hand p.life t.flags", write:"p.hand g.stack",
    steps:[
      ["game.enter authority.beforeDiscard rules.turnLimit authority.authority","authority.伪帝 logSkill gift","mode limit chooseSeat chooseCard give","固定预算，逐张列手牌与未收过的群将组合，不另筛 @canGift。确认才交付，扣预算并排除该人。停止后按现有手牌继续通常弃牌。"],
    ],
  },
  {
    id:"nzry_kuizhu", name:"溃诛", trigger:"实验桌离开自己弃牌阶段",
    guard:"N 为本阶段 scraps 长度且大于零。伤害模式要求存活者体力有可达总和 N。",
    cost:"可放弃，首名目标选定后必须完成合法集合。", target:"不同存活者，可含自己。",
    read:"t.scraps p.life p.hp", write:"p.hand p.hp g.stack",
    steps:[
      ["game.enter authority.afterPaymentPhase authority.authority authority.canCover","authority.溃诛 authority.点选","count option chooseSeat","先选摸牌或可完成的伤害模式。摸牌可选 1 至 N 人提前确认，预算或人选耗尽自动结束。"],
      ["authority.group authority.canCover rules.seatOrder","authority.点选 logSkill draw damage","check target draw damage","伤害分支每步扣所选体力，余量须非负且剩余座位可凑齐，余量零可确认。最终按自己起算的座次分别摸 1 或各受自己造成的 1 点伤害。"],
    ],
  },
  {
    id:"nzry_zhizheng", name:"掣政", trigger:"自己出牌阶段造成伤害前及离开出牌阶段",
    guard:"受影响者是存活他人且其攻击范围不含自己。弃牌还要求本阶段 played 少于这类人数。",
    cost:"强制，有合法弃牌项时必选一项。", target:"当前伤害目标，或离场时符合条件的一名他人。",
    read:"t.seat t.phase t.played d.source d.target p.equipment p.hand p.life", write:"p.hand p.equipment g.discardPile g.rng",
    steps:[
      ["effects.resolveEffect authority.preventedByRange authority.outside rules.threatens","damage","range prevent","仅来源为出牌中的回合座时逆向检查攻击范围，命中条件即播报并停止此笔伤害。"],
      ["vows.rememberUse authority.afterPlay use.zoneOptions","logSkill take","count chooseCard random discard","多目标牌按一次使用计。离场重新数人，少用时从其可弃区域选随机手牌或明置装备弃一，无候选结束。"],
    ],
  },
  {
    id:"nzry_lijun", name:"立军", trigger:"实验桌其他吴势力角色自己出牌阶段使用单体杀后",
    guard:"存在存活且有立军的主将，使用者本回合尚未接受，杀材料至少一张仍在处理区。",
    cost:"吴将可拒绝，接受交出可收材料。主将再独立选择是否增援。", target:"主将及该吴将。",
    read:"p.life p.general t.flags t.phase g.resolving u.materials", write:"p.hand g.resolving t.flags",
    steps:[
      ["use.commit authority.afterStrike authority.authority","authority.立军 logSkill flag gain","mode decide record gain","预存实际材料，轮到时重筛处理区与主将状态。吴将接受后记立军，主将逐张取得剩余材料。"],
      ["authority.authority filters.extendedAttack","authority.增援 flag draw","decide mark draw quota","使用者仍活时主将可选择增援，接受则记旗并让使用者摸 1，本回合杀上限加 1。"],
    ],
  },
  {
    id:"nzry_juzhan", name:"拒战", trigger:"实验桌单体杀目标开始，父荫之后、鞬出之前",
    guard:"不同角色，使用者存活，尚未处理 stance。目标阳优先，其拒绝也不再问使用者阴。使用者阴仅在目标不具备阳分支时检查。",
    cost:"均可拒绝。阴须从目标处获得一张牌。", target:"本次杀的另一方。",
    read:"u.stance u.actor u.target p.yin p.life p.hand p.equipment", write:"u.stance p.yin p.hand p.equipment t.bans g.rng",
    steps:[
      ["use.beginTarget vows.offerStance use.zoneOptions","target logSkill draw take","option draw take random","先保存 stance=true 的本目标重入。阳由目标决定，自己再使用者各摸 1。阴由使用者选择盲取手牌或指定装备。放弃不翻态。"],
      ["vows.changeStance vows.barred","stance target","mark suppress continue","成功后阳转阴或阴转阳，本回合追加原使用者不能再向该目标用牌的有向禁令。随后继续本次杀。"],
    ],
  },
  {
    id:"dcwanglie", name:"往烈", trigger:"实验桌自己出牌阶段距离校验及用牌付款前",
    guard:"当前回合座为使用者，insist 未决定。放宽距离只看此前含他人目标的用牌数小于 2。",
    cost:"距离自动。可选不可响应，代价是本阶段后续不能以他人为目标。", target:"该牌的原目标集合，此后仅允许自己。",
    read:"t.seat t.phase t.directed u.insist t.flags", write:"u.insist t.directed t.flags t.played",
    steps:[
      ["filters.longShot use.commit vows.insist effects.resolveEffect","insist","range decide continue","由使用者而非代付者作答，两个结果均带原 payer、active、counted 重入提交，无重复询问。"],
      ["vows.rememberUse vows.barred filters.forbidden","-","target count mark suppress","先取本次目标再置往烈。每张含他人目标的使用只累计一次 directed，以后选他人被阻止。"],
      ["use.validateTarget use.applyCard responses.answer","validate apply hit resolveReply","counter respond slash","本次跳过无懈窗口，攻击直接进命中，决斗、南蛮及借刀按无响应作答。"],
    ],
  },
];
