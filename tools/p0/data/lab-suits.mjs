export const suits = [
  {
    id:"nzry_longnu", name:"龙怒", trigger:"实验桌自己出牌阶段入口",
    guard:"持有技能且存活，按触发前的阴阳状态分支。失去体力或上限后仍活着才变色。",
    cost:"强制，阳失去 1 体力，阴减 1 体力上限。", target:"自己和本阶段手牌、宝物储牌。",
    read:"p.hp p.maxHp p.yin t.phase t.fury p.hand p.storage", write:"p.yin g.rotated p.hp p.maxHp p.hand t.fury",
    steps:[
      ["reactions.specialPhase chain.chain","chain.龙怒 loseHp loseMaxHp chain.变色","mark loseHp loseMaxHp draw","保存原态并翻转，先付生命代价再计算。阳按现在已损体力摸牌并置 fire，阴按现在体力摸牌并置 thunder。"],
      ["rules.materials filters.forcedStrike filters.longShot","-","face convert range","阳态效果强制红色牌按火杀，出牌阶段火杀放开距离。阴态效果强制普通和延时锦囊按雷杀，均先于常规单牌转换。"],
      ["filters.freeThunder rules.slashBudget use.commit game.transition","-","quota expire","雷模式的单实体雷杀或锦囊材料免杀次数，提交不计次。结束出牌删除 fury，强制转换也受自己出牌阶段约束。"],
    ],
  },
  {
    id:"nzry_jieying", name:"结营", trigger:"实验桌开局、横置或解除、回复、手牌上限及自己的结束阶段",
    guard:"本体有结营。群体上限要求场上有未死的结营持有者。结束时有未横置的其他存活者才开选择。",
    cost:"强制。有可选横置目标时必选，同袍选择至少一名可选者。", target:"自己、未横置的他人及横置角色。",
    read:"p.linked p.life p.hp t.seat", write:"p.linked p.hand",
    steps:[
      ["game.createGame chain.releaseChain use.applyCard damage.heal chain.linkUp","apply","link prevent","开局即横置，属性伤害的重置与牌造成的解除被拦截。有效回复后若未横置则重试横置。"],
      ["filters.extendedLimit","-","limit","任意已横置者在通常上限公式中加 2，多名结营不叠加。"],
      ["reactions.specialPhase chain.chain chain.linkUp","chain.结营 chain.横置 chain.同袍 draw","chooseSeat link draw","结束阶段指定另一人尝试横置，即使谦节拦截仍进入同袍。按当前横置集合逐个选不重复角色，至少选一人后可结束，按回合座起顺序各摸 1。"],
    ],
  },
  {
    id:"new_guixin", name:"归心", trigger:"实验桌受伤后按实际伤害点数逐点询问",
    guard:"自己存活仍有技能，至少一名存活他人有可获得的区域牌。",
    cost:"拒绝只跳过当前一点。接受则这一轮取完自己翻面。", target:"从当前回合座起的每名其他存活者。",
    read:"p.life p.hand p.equipment p.delays p.faceDown g.rules", write:"p.hand p.equipment p.delays g.rng p.faceDown",
    steps:[
      ["reactions.wounded tribute.tribute","tribute logSkill","count option continue","先为剩余点数预排下一次，当前可选优先手牌、装备或判定区。无任何合法牌时停止余轮。"],
      ["tribute.available tribute.tribute reactions.reaction","tribute take ability.翻面","check random take flip","每人重查，优先区不可取则按手牌、装备、判定顺序回退。多件场牌随机选，手牌由 take 盲取。全轮结束翻面。"],
    ],
  },
  {
    id:"feiying", name:"飞影", rules:[105], trigger:"实验桌有向距离 @distance 查询",
    guard:"规则 105 按技能绑定，拥有者是 target。",
    cost:"无，只读。", target:"他人到自己的距离。",
    read:"p.general p.life g.rules", write:"-",
    steps:[
      ["lab.extra rules.distances core.distanceQuery core.modify","-","check distance","在基础距离及坐骑修正后按被查询目标加 1，与其他修改器合并，并遵循同座、存活和距离边界处理。"],
    ],
  },
  {
    id:"yeyan", name:"业炎", trigger:"实验桌自己出牌阶段主动，整局一次",
    guard:"未发动。集中分支要求手牌四种原花色齐备。",
    cost:"点火前可放弃。分散无实体费用，集中弃四花色各一手牌并失去 3 体力。", target:"存活者可含自己。分散 1 至 3 人，集中 1 或 2 人。",
    read:"p.spent p.hand p.life t.seat", write:"p.spent p.hand p.hp g.discardPile g.patterns g.stack",
    steps:[
      ["actions.activeTalents four.four four.chooseSuits","four.业炎 four.花色","option chooseCard private","分散直接分配，集中逐次收四种不同原花色手牌，选择阶段不扣牌。"],
      ["four.allocate","four.分配 four.点火","chooseSeat count damageValue","分散每人 1 点，不重复，可提前确认。集中首人先分 2，可直接确认 2、同人集中 3 或再给另一人 1。"],
      ["four.ignite patterns.witness four.debit","four.点火 loseHp damage","awaken record discard loseHp damage link","确认后登记限定与分配，按回合座起合并每人火伤并预排可传导伤害。集中先整批弃牌再流失 3，已提交的伤害不因支付者死亡而自动撤回。"],
    ],
  },
  {
    id:"qinyin", name:"琴音", trigger:"实验桌离开自己的弃牌阶段",
    guard:"本阶段 compulsory 至少 2，指自己实际按弃牌动作移出的手牌，结算复验。",
    cost:"可拒绝。", target:"按自己起算座次的全体在场角色，含自己。",
    read:"t.compulsory t.phase p.life p.hp", write:"p.hp p.life",
    steps:[
      ["zones.detach authority.afterPaymentPhase four.four","four.琴音 logSkill heal loseHp","count option heal loseHp","达到阈值只开一次，选全体各回复 1 或全体各流失 1。按人依序结算并等各自反应，流失不算伤害。"],
    ],
  },
  {
    id:"drlt_poxi", name:"魄袭", trigger:"实验桌自己出牌阶段主动，每回合一次",
    guard:"有手牌的其他存活者。要实际弃牌，双方合计须能凑齐四种原花色。",
    cost:"选人即占次，察看后可不弃。提交时从双方手牌合计弃四花色各一。", target:"一名其他存活者及自己。",
    read:"p.hand p.life t.flags", write:"t.flags p.hand p.maxHp p.hp g.patterns g.discardPile",
    steps:[
      ["actions.activeTalents four.four inspection.privateHand four.chooseSuits","four.魄袭 logSkill flag four.花色","chooseSeat mark private chooseCard","只有发起人看到对方手牌。已用花色不可再选，凑不齐仅可放弃，选四张即自动提交。"],
      ["four.chooseSuits patterns.witness four.debit game.resume filters.extendedLimit","loseMaxHp heal draw","record discard loseMaxHp skip limit heal draw","按自己出的张数记账并整批弃牌。零张减 1 上限，一张置停牌旗，恢复时结束出牌且本回合手牌上限减 1，两张无附加结果，三张回复 1，四张摸 4。"],
    ],
  },
  {
    id:"drlt_jieying", name:"劫营", trigger:"实验桌回合开始、持营收益、拥有者结束阶段及受让者回合收尾",
    guard:"无营且回合座有劫营时创建。移交要求营仍由拥有者持有，收取要求受让者仍存活且持营。",
    cost:"可不移交，收取时即使空手也消耗营。", target:"先自己，后可选一名其他存活者。",
    read:"g.camp p.life p.hand t.seat", write:"g.camp g.camps p.hand g.transfers",
    steps:[
      ["game.begin camp.enterCamp events.openingDraw filters.extendedAttack filters.extendedLimit","-","record drawCount quota limit","回合开始登记 owner 和 holder。持营者正常摸牌基值、杀预算及通常手牌上限各加 1。"],
      ["reactions.specialPhase camp.camp","camp","chooseSeat mark record","拥有者结束阶段可将持有权给一人，所有权不变，记录转移账位置。"],
      ["game.begin camp.camp camp.releaseCamp","camp","expire take private","他人持营的回合预排收取，翻面跳过也算。先销营，再将其全部手牌逐张转给拥有者，不公开实体。拥有者死亡或被断肠、持有者死亡均释放营。"],
    ],
  },
];
