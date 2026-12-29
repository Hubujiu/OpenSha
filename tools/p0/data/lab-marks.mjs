export const marks = [
  {
    id:"nzry_junlve", name:"军略", trigger:"实验桌实际伤害的 afterDamage 首次处理",
    guard:"有军略、未死亡、伤害量非零。按受伤方及非空来源分别检查。",
    cost:"自动。", target:"自己。",
    read:"p.life p.strategy d.source d.target", write:"p.strategy",
    steps:[
      ["skills.afterDamage strategy.earnStrategy","afterDamage","listen count","先入受伤方账，再入来源账，按实际伤害点数累加，无上限。自伤可计两次，带 reaction 的重入不会再记。"],
      ["identity.fall maneuvers.silence","-","expire","死亡或被断肠时移除军略计数。"],
    ],
  },
  {
    id:"nzry_cuike", name:"摧克", trigger:"实验桌自己出牌阶段入口",
    guard:"持有摧克，首次效果由军略奇偶决定，追击重查军略大于 7 且有其他存活者。",
    cost:"首击可放弃，不耗军略。齐攻另行确认并清空所有军略。", target:"首击可选任一存活者，齐攻所有其他存活者。",
    read:"p.strategy p.life p.linked p.hand p.equipment p.delays", write:"g.stratagem p.strategy p.linked p.hand p.equipment p.delays g.discardPile p.hp",
    steps:[
      ["reactions.specialPhase strategy.strategy chain.linkUp","strategy.摧克 strategy.首击 damage","chooseSeat count record damage link","首击记录目标。奇数造成 1 点普通伤害，偶数含零先尝试横置。两者都先预排追击。"],
      ["strategy.stripOne use.zoneOptions","strategy.弃牌 take discard","chooseCard random discard","偶数另弃该人一张可弃牌，含装备和判定区。自己手牌可指定，他人手牌随机，无牌则略过。横置受阻不取消弃牌。"],
      ["strategy.strategy rules.seatOrder","strategy.追击 strategy.齐攻 damage","check decide count damage","等首击及反应全部结束，含刚获得的军略，再查阈值。接受则先归零再按座次向其余存活者各造成 1 点，后续伤害可重新累积。"],
    ],
  },
  {
    id:"nzry_dinghuo", name:"绽火", trigger:"实验桌自己出牌阶段主动，整局一次",
    guard:"有军略、尚未使用，有存活的横置者。",
    cost:"列阵前可放弃，提交后消耗全部军略并记限定。", target:"1 至军略数名不同横置者，可含自己，最后从其中仍存活者选一人。",
    read:"p.spent p.strategy p.life p.linked p.equipment g.fireline", write:"p.spent p.strategy g.stratagem g.fireline g.disarms p.equipment g.discardPile p.hp",
    steps:[
      ["actions.activeTalents strategy.canKindle strategy.chooseLine strategy.strategy","strategy.绽火 strategy.列阵","chooseSeat check awaken count record","逐人选择，可提前确认，选满或无余人自动提交。按座次复验横置、去重、人数，冻结队列并耗尽军略。"],
      ["strategy.stripLine payment.payment","strategy.卸甲 payment","record discard continue","列阵后直接开始首席。逐座位记转移边界，活人同步弃掉该座全部装备，待反应完成才检查下一人。"],
      ["strategy.stripLine strategy.strategy","strategy.点火 damage","chooseSeat damage link expire","自己存活且有人可选时必选原列阵中的一名存活者，清队列，造成 1 点可传播火伤。无人可选只清队列。"],
    ],
  },
  {
    id:"baonu", name:"狂暴", trigger:"实验桌建局及每笔实际伤害首次 afterDamage",
    guard:"结算时未死亡且拥有狂暴。",
    cost:"自动。", target:"自己。",
    read:"d.source d.target p.life p.rage", write:"p.rage",
    steps:[
      ["game.createGame skills.afterDamage rage.gainRage","afterDamage","listen count","开局置 2 暴怒。受伤者和非空来源各按实际点数加，自己伤自己可重复计，濒死但未死亡仍可记。"],
      ["identity.fall maneuvers.silence loadout.dropRage","-","expire","阵亡和断肠同步清暴怒与无前名单。"],
    ],
  },
  {
    id:"wumou", name:"无谋", trigger:"实验桌普通锦囊的使用时，含无懈，逐次使用一次",
    guard:"生效牌面为锦囊，使用者未死且有技能，不含延时。",
    cost:"有暴怒时弃一枚或流失 1 体力，无暴怒必流失。", target:"自己。",
    read:"u.card u.as p.rage p.life", write:"p.rage p.hp g.ragePaid",
    steps:[
      ["effects.resolveEffect rage.trickFee rage.rage rage.charge","time rage.无谋 loseHp","face option pay record loseHp","目标结算前按卡牌实体记账。有暴怒才询问，无暴怒同步执行零标记支付。流失分支排 loseHp，事后被无懈也不退款。"],
    ],
  },
  {
    id:"ol_wuqian", name:"无前", trigger:"实验桌自己出牌阶段主动，可对不同角色重复",
    guard:"暴怒至少 2，目标本回合尚未列入 breaches。",
    cost:"可取消，确认支付 2 暴怒。", target:"一名其他存活者，自己获得无双。",
    read:"p.breaches p.rage p.life t.seat", write:"p.rage p.breaches g.ragePaid",
    steps:[
      ["rage.rageOptions rage.chooseRage rage.rage rage.charge","rage.无前","chooseSeat pay mark record","选定才按目标座位记 2 点支出并追加破防名单。"],
      ["loadout.learned loadout.suppressedArmor game.begin identity.finish","-","grant armor suppress expire","名单非空派生无双，名单座位的防具失效，即使更换防具仍受影响。换回合、死亡、断肠及终局清除。"],
    ],
  },
  {
    id:"ol_shenfen", name:"神愤", trigger:"实验桌自己出牌阶段主动，每回合一次",
    guard:"暴怒至少 6，有其他存活者，未记神愤。",
    cost:"可取消。确认支付 6 暴怒，结尾自己翻面。", target:"从自己下家开始的其他角色。",
    read:"p.rage t.flags p.equipment p.hand p.life", write:"p.rage t.flags g.ragePaid p.hp p.equipment p.hand g.discardPile p.faceDown",
    steps:[
      ["rage.rageOptions rage.chooseRage rage.rage","rage.神愤 damage","decide pay mark damage","确认才扣并记旗，按同一座次名单分三轮。第一轮各受 1 点普通伤害。每人结算及其反应完成后才推进。"],
      ["rage.rage payment.payment reactions.reaction","rage.弃装备 rage.弃四张 payment ability.翻面","discard private continue flip","第二轮各按当时装备区整批弃，第三轮各弃至多四手牌，超过四张自己选，否则全弃。死亡者略过，最后发动者翻面。"],
    ],
  },
  {
    id:"renjie", name:"忍戒", trigger:"实验桌自己实际受伤后的首次 afterDamage 及自己弃牌阶段的 discard 动作",
    guard:"结算时为 alive 且有忍戒。",
    cost:"自动。", target:"自己。",
    read:"t.seat t.phase p.life p.endurance", write:"p.endurance",
    steps:[
      ["skills.afterDamage endurance.creditWound endurance.gain","afterDamage","listen count","救援后按这笔实际受伤点数加忍。若已有极略且忍大于零，另排一次放逐选择。"],
      ["game.transition endurance.creditDiscard endurance.gain","-","discard count","只按自己弃牌阶段实际提交的每个弃牌动作加一。技能支付、任意失牌和重铸无此计数。"],
    ],
  },
  {
    id:"sbaiyin", name:"拜印", trigger:"实验桌自己准备阶段入口",
    guard:"存活且有拜印，未觉醒，忍至少 4。",
    cost:"强制，减 1 体力上限，保留忍。", target:"自己。",
    read:"p.endurance p.life p.spent", write:"p.spent p.maxHp p.hp",
    steps:[
      ["reactions.specialPhase endurance.endurance loadout.learned","endurance.拜印 loseMaxHp","awaken grant loseMaxHp","先登记拜印派生极略，再排降低上限，不扣忍。"],
    ],
  },
  {
    id:"jilue", name:"极略", trigger:"拜印后出牌阶段主动、判定改判、受到实际伤害后及使用锦囊时",
    guard:"存活，有极略，至少一忍。制衡与完杀分别每回合一次，改判还需有合法材料。",
    cost:"每个分支确认才扣 1 忍，允许放弃。制衡和鬼才另付所选实体。", target:"制衡、完杀、集智作用自己，放逐选一名他人，鬼才作用当前判定。",
    read:"p.endurance p.finalBlow p.spent p.hp p.maxHp p.hand p.equipment p.storage t.flags u.as u.materials", write:"p.endurance g.enduranceUse p.finalBlow p.pressure t.flags p.hand p.equipment p.storage p.faceDown g.resolving g.discardPile",
    steps:[
      ["endurance.tactics endurance.endurance endurance.decide","endurance.制衡 endurance.发动 payment draw","chooseCard mark pay discard draw","制衡逐张选至少一张手牌或装备，确认扣忍记旗再整组支付，摸弃牌数，原有手牌非空且全弃额外摸 1。"],
      ["endurance.endurance endurance.decide loadout.learned","endurance.完杀 endurance.发动","decide pay grant","主动完杀确认扣忍置 finalBlow，本回合获得完杀，限制救援人。"],
      ["damage.distress endurance.sealRescue endurance.endurance loadout.suppressed game.begin","distress rescue endurance.解禁","dying suppress count expire","强化完杀在救援前给回合座与患者以外的人加一层 pressure，保留锁定技例外。完整救援与死亡链后逐层解禁，换回合去 finalBlow。"],
      ["judge.replaceJudge endurance.offerRetrial filters.retrialCards endurance.decide","replaceJudge endurance.发动 swapJudge","chooseCard pay retrial continue","鬼才先于普通改判，手牌、装备和储牌按响应权限过滤。接受扣忍，以选牌换掉旧判定牌，剩余座位按新牌继续。拒绝原判定牌继续。"],
      ["endurance.creditWound endurance.endurance endurance.decide","endurance.放逐 endurance.发动 draw ability.翻面","chooseSeat pay draw flip","每次受伤结算后只问一次放逐。确认扣忍，让他人摸自己当前已损体力数，再翻面。"],
      ["slots.wisdom endurance.endurance endurance.decide slots.insight","endurance.集智 endurance.发动 insight discard flag","face pay draw discard limit","集智仅未转换且无材料表或单一原实体的锦囊、延时。扣忍后摸 1，若为基本牌可弃掉增本回合手牌上限 1。"],
    ],
  },
  {
    id:"lianpo", name:"连破", trigger:"实验桌每回合收尾，包括别人的回合",
    guard:"司马懿·神本回合有首名被归属击杀者仍死亡，自己存活且有技能，仍有未死敌方。",
    cost:"可拒绝，不消耗忍。", target:"自己。",
    read:"t.slain p.team p.life p.silenced", write:"t.slain g.enduranceUse g.extraTurns",
    steps:[
      ["identity.fall endurance.creditDeath game.begin endurance.planPursuit","endurance.连破","death record continue","开始预排末尾检查。击杀仅登记首名死者，自己死亡或断肠等失效路径清账。"],
      ["endurance.pursue endurance.endurance endurance.decide game.advance","endurance.发动 extraTurn","decide check extraTurn","尾部复查，对局仍进行才可选。确认记一次连破决策并将额外回合入队，受额外回合调度规则约束。"],
    ],
  },
  {
    id:"drlt_duorui", name:"夺锐", trigger:"实验桌自己出牌阶段对他人造成实际伤害后",
    guard:"张辽·神与目标均存活，自己无借技且没有待发授权。对方明置原将的原有技能在 seizable 白名单且仍有效。",
    cost:"可放弃。有开放栏须废其中一个，五栏全废才能免付。", target:"本次受伤者的一项可借技能。",
    read:"t.phase t.seat p.general p.disabled p.seized p.withheld g.stack", write:"g.exchange p.disabled p.equipment p.seized p.withheld g.discardPile",
    steps:[
      ["skills.afterDamage seizure.afterInjury seizure.eligible seizure.skills seizure.choices","afterDamage seizure","check chooseCard option","按原始将表而非当前化身、衍生或规则标题生成技能与栏位组合，结算复验。"],
      ["seizure.seizure slots.closeSlots loadout.has","seizure","record slot grant suppress continue","先记交换回执并预排 grant，再关栏弃装。等全部失装反应结束才写入借方 seized 和被借方 withheld，新技不能追溯响应费用。"],
      ["game.begin seizure.returnSkill identity.fall identity.finish maneuvers.silence","-","expire grant","被借方回合结束切换时（含跳过）、任一方死亡、借方被断肠或终局撤销两侧状态，并清理未发的授权。"],
    ],
  },
  {
    id:"drlt_zhiti", name:"止啼", trigger:"实验桌手牌上限查询，及自己受伤、拼点胜出或决斗胜出之后",
    guard:"另一方存活、已受伤且在自己的攻击范围内。恢复栏要求张辽·神仍有废栏。",
    cost:"自动扣上限。恢复窗口有合法栏必须选择一栏。", target:"压制的他人，或恢复自己的栏。",
    read:"p.life p.hp p.maxHp p.disabled p.equipment", write:"p.disabled g.exchange g.clashes",
    steps:[
      ["seizure.intimidates filters.extendedLimit rules.threatens","-","range limit","按能威慑受伤者的其他存活止啼持有者数量逐一扣上限，最低 0。"],
      ["seizure.afterInjury actions.compareCards responses.resolveReply seizure.wonClash","afterDamage ability.比点 resolveReply seizure","damage compare duel record","受伤要求非空且不同来源。拼点严格胜或普通决斗对方最终未应答才记胜局，南蛮和拼点平局除外。"],
      ["seizure.eligible seizure.choices seizure.seizure","seizure","check option slot","实际选择时再核伤势、方向、距离和废栏。按一项恢复，写回执并仅删对应 disabled 项，不自动装回装备。"],
    ],
  },
];
