export const pledges = [
  {
    id:"nzry_jianxiang", name:"荐降", trigger:"实验桌成为他人用牌的目标，开始处理此目标时",
    guard:"非自己用牌，目标存活且持有技能，当前 use 尚未 advised。",
    cost:"可放弃。", target:"全体在场角色中手牌数最少的一人，可为自己。",
    read:"u.actor u.advised p.hand p.life t.seat", write:"u.advised p.hand g.stack",
    steps:[
      ["use.beginTarget counsel.recommend rules.seatOrder","target logSkill draw","count chooseSeat draw continue","从当前回合座起找并列最少者，预排带 advised=true 的目标续体。选中者摸 1 或跳过，然后恢复同一目标，不重复询问。"],
    ],
  },
  {
    id:"nzry_shenshi", name:"审时", trigger:"实验桌阳为出牌阶段主动，阴为受到其他角色伤害之后",
    guard:"自己存活且持有技能，有手牌或装备。阳本回合未主动用过，阴要求来源存活。",
    cost:"阳可取消。阴可拒绝察看，察看后必须交一张手牌或装备。", target:"阳选其他人中手牌最多者之一，阴选实际伤害来源。",
    read:"p.yin t.flags p.life p.hand p.equipment d.source d.counsel g.stack", write:"p.yin t.flags p.hand p.equipment p.hp g.stack",
    steps:[
      ["counsel.canAdvise counsel.gifts counsel.counsel","counsel.审时 logSkill flag counsel.阳 gift damage","chooseSeat chooseCard mark give damage","阳确认才记次并转阴，先赠一张再造成带 counsel 的 1 点普通伤害。"],
      ["damage.damage counsel.counsel","counsel.赏功 draw","death chooseSeat draw","该笔伤害令目标体力不大于 0 才排赏功，救援后确认已死才可选手牌不足四张的一人补至四张。"],
      ["reactions.wounded counsel.counsel","counsel.察看 logSkill counsel.赠牌 counsel.阴 gift","decide private chooseCard mark give","阴接受后只向自己显示对方手牌。选牌后先转阳，在最近 closeOrders 边界前插入私有核验任务，再压入赠牌。"],
      ["counsel.counsel counsel.shortage","counsel.核验 draw","check record draw","回合末仍有审时且赠出的同一实体在对方手牌或装备中，自己才补至四张。"],
    ],
  },
  {
    id:"nzry_mingren", name:"明任", trigger:"实验桌开局和自己的结束阶段入口",
    guard:"存活，仍持有明任且选择时有手牌。",
    cost:"开局摸后有牌必选，结束阶段可放弃换任。", target:"自己的一张手牌及首张任。",
    read:"p.life p.hand p.fields", write:"p.hand p.fields g.transfers",
    steps:[
      ["writ.openingWrits writ.writ deposits.deposit","logSkill draw writ.明任 writ.托付","draw chooseCard pile reveal","开局按玩家顺序播报并摸 2，再指定一张手牌经处理区置为公开的任。"],
      ["reactions.specialPhase writ.writ deposits.swapDeposits","writ.易任 writ.托付","decide chooseCard exchange","结束时可用一张手牌换回原任。先存新任再收回原首张，若当前没有任则直接存入。"],
    ],
  },
  {
    id:"nzry_zhenliang", name:"贞良", trigger:"实验桌阳为出牌阶段，阴为回合外使用或打出牌的结算后",
    guard:"存在任，按花色修正后的颜色匹配。阳每回合一次，阴材料非空且须全部同任色。",
    cost:"阳可放弃，确定后弃一张同色手牌或装备。阴可放弃。", target:"阳选支付后攻击范围内一名他人，阴选任一在场角色。",
    read:"p.yin p.fields p.hand p.equipment t.flags t.seat u.materials", write:"p.yin t.flags p.hand p.equipment p.hp g.discardPile",
    steps:[
      ["writ.canPledge writ.like writ.writ rules.threatens","writ.贞良 logSkill flag writ.转换 discard damage","face range chooseSeat mark discard damage","逐费用重算攻击范围，选定置旗并转阴，再弃牌和造成 1 点伤害。"],
      ["use.commit responses.answer writ.afterPledge writ.writ","writ.答礼 logSkill writ.转换 draw","listen check chooseSeat mark draw","同色用牌或响应下方预排答礼，结算时重查阴态与技能。接受先转阳，后令所选者摸 1。"],
    ],
  },
  {
    id:"zhengrong", name:"征荣", trigger:"实验桌提交攻击、决斗、南蛮或火攻类用牌",
    guard:"候选在本次目标快照内，仍存活且手牌数不少于自己，有手牌或装备。",
    cost:"可放弃，每次使用至多收一张。", target:"符合条件的一名实际目标。",
    read:"u.actor u.card p.hand p.equipment p.life", write:"p.hand p.equipment p.fields g.rng",
    steps:[
      ["use.commit honor.onThreat honor.honor","honor.征荣","target count chooseCard","按 Behaviour 的 attack、challenge、invasion、fireAttack 冻结名单。轮到时重查手牌。自己手牌及各目标装备可明选，他人手牌只列随机项。"],
      ["honor.honor deposits.deposit","logSkill honor.取荣","random take pile reveal","确认后才抽取随机实体或取指定实体，转入自己的公开荣。"],
    ],
  },
  {
    id:"hongju", name:"鸿举", trigger:"实验桌自己准备阶段入口",
    guard:"未发动，荣至少三张，unlock 通过。",
    cost:"强制觉醒并减 1 体力上限，可交换零至多对牌。", target:"自己手牌与荣。",
    read:"p.fields p.hand p.spent g.transfers", write:"p.fields p.hand p.spent g.thresholds p.hp p.maxHp",
    steps:[
      ["reactions.specialPhase honor.honor deposits.matching","honor.鸿举 matching.鸿举","check chooseCard private","播报后逐对选择一张原手牌与一张原荣，均不重复，每对完成后才能停止，也可一开始就完成。"],
      ["deposits.swapDeposits deposits.threshold loadout.learned","matching.鸿举 loseMaxHp","exchange record awaken grant loseMaxHp","整批交换先存后取，记录三荣证据对应的转移前缀，登记鸿举派生清侧，再降低上限。"],
    ],
  },
  {
    id:"qingce", name:"清侧", trigger:"实验桌鸿举觉醒后出牌阶段主动，可重复",
    guard:"learned 成立，有荣，至少一名存活者有装备或判定牌。",
    cost:"可放弃取荣，取后须弃一张手牌，可用刚收回的荣。", target:"自己一张荣及场上一张装备或判定牌。",
    read:"p.fields p.hand p.spent p.equipment p.delays", write:"p.fields p.hand p.equipment p.delays g.discardPile",
    steps:[
      ["honor.canClear honor.honor deposits.reclaim","honor.清侧 logSkill honor.收荣","grant chooseCard gain","先选荣并收回手牌。已预排仅手牌可付的一张费用，获得反应先处理。"],
      ["payment.payment honor.honor","payment honor.除牌 take","pay discard chooseCard","支付完成后重列全场装备与判定区实体，仍有候选必须指定一张弃置，可选自己的。"],
    ],
  },
  {
    id:"nzry_chenglve", name:"成略", trigger:"实验桌自己出牌阶段主动，每回合一次",
    guard:"未记成略。花色奖励要求足额选择所需手牌。",
    cost:"主动后阳摸 1 弃 2，阴摸 2 弃 1，不足按实际可选数弃。", target:"自己，本回合符合花色的牌。",
    read:"p.yin t.flags p.hand t.suits t.drank", write:"p.yin t.flags p.hand t.suits g.discardPile t.reserveWine",
    steps:[
      ["actions.activeTalents study.study filters.printed","study.成略 draw study.定色 payment","mark draw chooseCard face pay","先翻态并记次，摸完逐张选不重复手牌。仅足额时在支付前写入所选有效花色，再整批支付。"],
      ["filters.freeSuit filters.longShot rules.slashBudget rules.targets usage.spend","-","range quota check","本回合材料须命中已记花色，多材料须全同花。放开距离、杀和酒的额度，连续喝酒可把已有酒力累计到 reserveWine。"],
    ],
  },
  {
    id:"nzry_shicai", name:"恃才", trigger:"实验桌每回合首次使用各类别的牌，含无懈响应",
    guard:"延时按锦囊计，使用时先占座位和类别键。处理时技能仍在，有原材料留在处理区。",
    cost:"可拒绝。即使拒绝或材料已移走也已用首次机会。", target:"本次用牌仍可放回的材料。",
    read:"t.flags g.resolving u.card u.materials u.study", write:"t.flags u.study g.resolving g.drawPile p.hand",
    steps:[
      ["use.commit responses.resolveReply study.recordFamily study.afterUse responses.followCounter","study.恃才","record mark decide","先按结算牌面登记，非装备在使用收尾、无懈在各自逆序收束时重筛材料。"],
      ["use.beginTarget study.beforeEquip","target logSkill study.置顶","option continue equip","装备改在装上前询问。选装备以 study=false 重入，选置顶则不执行装备。"],
      ["study.study study.stackOrder","study.恃才 logSkill study.置顶 draw","chooseCard reorder draw","非装备可接受或放弃。多张先选最上方，最后一张自动确定，整组仍在处理区才逆序压顶再摸 1。"],
    ],
  },
  {
    id:"nzry_cunmu", name:"存目", trigger:"实验桌通用摸牌函数，包括技能摸牌",
    guard:"回合号大于 0 且摸牌人有存目。",
    cost:"强制。", target:"自己的整次摸牌。",
    read:"t.number g.drawPile g.discardPile", write:"g.drawPile g.discardPile p.hand g.rng",
    steps:[
      ["zones.draw zones.takeBottom zones.refill movement.receive","draw","draw reorder signal","本次逐张从底端取，空堆正常回洗，按实际数量发摸牌和获得事件。开局发牌、取顶判定以及指定获得实体不受影响。"],
    ],
  },
];
