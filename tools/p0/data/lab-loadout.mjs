export const loadout = [
  {
    id:"olliangyin", name:"良姻", trigger:"实验桌回合号为正、未终局时，实体跨越附属区或宝物储牌与普通区域之间的边界",
    guard:"每个持有者每回合每个方向仅首笔开放，取回方向还要求双方有可弃手牌或装备。",
    cost:"可拒绝，入栈前已经占次数。返回通常区域时双方各弃一张。", target:"一名其他存活者与自己，回复可选二者之一。",
    read:"p.life p.hand p.equipment p.fields p.hp p.maxHp t.number t.flags", write:"t.flags p.hand p.equipment g.discardPile p.hp",
    steps:[
      ["movement.move movement.outside strings.strings","strings.良姻 logSkill draw payment","listen mark chooseSeat draw discard","目标区在界外记出，接受则自己、对方各摸 1。目标区回到界内记入，接受则同序各付一张。界外到界外无触发。"],
      ["strings.strings","strings.回复 heal","count chooseSeat heal","两步完成后按自己当前附属牌数比双方手牌数。可任选一名存活、受伤且相等者回复 1，也可放弃。"],
    ],
  },
  {
    id:"olkongsheng", name:"箜声", trigger:"实验桌准备阶段入口及结束阶段入口",
    guard:"处理时存活且未 muted。取回步骤至少需要一张非装备附属牌，否则没有托奏。",
    cost:"准备可取消，至少选一张才可确认。进入托奏后须指定使用者。", target:"自己存牌，随后可指定任一在场角色使用装备。",
    read:"p.fields p.life p.hand p.equipment p.disabled g.rules", write:"p.fields p.hand p.equipment g.resolving g.discardPile p.hp",
    steps:[
      ["strings.stringsPhase strings.chooseCards strings.strings deposits.deposit","strings.箜声 strings.储存 logSkill strings.确认","chooseCard pile reveal","逐张选不重复的手牌或装备，确认后按序整批存入附属区，仅第一张开同步失牌窗口。"],
      ["strings.strings deposits.reclaim","strings.取回 strings.托奏","gain chooseSeat","结束时先取回所有非装备。仍有附属牌才指定一名使用者，可选自己。"],
      ["strings.strings permissions.allowed use.commit","strings.装备 strings.使用 target loseHp","check play equip continue loseHp","逐次检验栏位、使用和替换权限。仅一项自动使用，多项由使用者选择，原持有者代付。每次用完再查，无可用项时该人流失 1，包括已用尽的情况。"],
    ],
  },
  {
    id:"drlt_qianjie", name:"谦节", trigger:"实验桌延时牌筛选、拼点筛选和横置结算",
    guard:"目标拥有谦节。阻止横置时目前未横置。",
    cost:"强制。", target:"自己作为目标。",
    read:"p.linked p.life p.hand p.delays", write:"-",
    steps:[
      ["filters.forbidden maneuvers.canMove actions.legalDuel actions.compareCards private-compare.compareTargets","ability.比点","target delay compare suppress","过滤延时牌及其迁移，拒绝作为拼点对手，公共比点结算时也复查。"],
      ["use.applyCard chain.linkUp","apply chain.横置","link cancel","铁索类牌试图新增横置时和技能 linkUp 均中止并播报，已横置后解除不由这一条阻止。"],
    ],
  },
  {
    id:"drlt_jueyan", name:"决堰", trigger:"实验桌自己出牌阶段主动，每回合一次",
    guard:"有尚未废除的栏组，未觉醒破势。",
    cost:"可放弃，确认后永久废除所选组，已有装备全部移走。", target:"自己武器、防具、两坐骑合组或宝物。",
    read:"p.disabled p.equipment p.benefit p.spent t.flags", write:"p.disabled p.equipment p.storage p.benefit t.flags p.hand g.discardPile",
    steps:[
      ["slots.slotOptions slots.handleSlot slots.breakSlot slots.closeSlots","slots.决堰 logSkill flag slots.废除","option slot discard mark","先记次。首次将选中组写入 benefit，之后只给当回合对应旗。选坐骑以 offensive 表示并同时废两个栏，武器即使首次也记当回合旗。"],
      ["filters.extendedAttack filters.extendedLimit filters.longShot slots.slotBuff slots.wisdom","draw slots.集智","quota limit range draw grant","武器永久项加 1 次杀、当回合旗加 3。防具立即摸 3 并使上限加 3。坐骑放开距离。宝物开启集智。各长期项依赖 benefit，临时旗随回合结束。"],
    ],
  },
  {
    id:"rejizhi", name:"集智", trigger:"决堰宝物奖励期间，使用锦囊或延时牌，含无懈响应",
    guard:"存活且未静默。结算检查 slotBuff，首次废宝物看 benefit，后续废宝物看本人回合的决堰-treasure 旗，临时奖励无需 learned。极略另付忍。",
    cost:"可拒绝，摸到基本牌后可选择弃掉该牌。", target:"自己及新摸到的单张。",
    read:"p.benefit t.flags p.hand g.drawPile", write:"p.hand g.drawPile t.flags g.discardPile",
    steps:[
      ["use.commit responses.resolveReply slots.wisdom slots.handleSlot","slots.集智 logSkill insight","listen decide draw","按生效牌面检查，宝物分支不要求原名或单实体。选择摸牌进入 insight，同步摸 1，手牌未恰增一张则止。"],
      ["slots.insight filters.extendedLimit","insight discard flag","face option discard limit","仅新牌为基本牌可选保留或先弃再追加带座位的集智旗，每道旗使当前回合该座位上限加 1。"],
    ],
  },
  {
    id:"drlt_poshi", name:"破势", trigger:"实验桌准备阶段入口",
    guard:"未发动且体力恰为 1 或五个装备栏全废。",
    cost:"强制，降低 1 体力上限并失去决堰。", target:"自己。",
    read:"p.hp p.disabled p.spent p.hand", write:"p.spent p.hp p.maxHp p.hand",
    steps:[
      ["reactions.specialPhase slots.handleSlot loadout.has loadout.learned","slots.破势 loseMaxHp","awaken suppress grant loseMaxHp","登记破势后决堰不可再发动，派生怀柔。既有 benefit 没有在此删除，先降低上限。"],
      ["slots.handleSlot vm.rule","slots.补牌 draw","count draw","继续存活才按降低后的体力上限补手牌，不足才摸。"],
    ],
  },
  {
    id:"drlt_huairou", name:"怀柔", trigger:"破势后，实验桌出牌动作枚举",
    guard:"learned 成立，手中或装备区有通过 recast 权限的装备牌。",
    cost:"每次重铸一张装备牌，无额外次数键。", target:"自己。",
    read:"p.spent p.hand p.equipment g.rules", write:"p.hand p.equipment p.storage g.discardPile",
    steps:[
      ["rules.legalActions permissions.permissions game.transition zones.detach","draw resume","grant play discard draw continue","枚举 recast。提交时播报怀柔，直接卸下并弃置实体，记录重铸事件。离区反应后摸 1 再恢复出牌。"],
    ],
  },
  {
    id:"drlt_xiongluan", name:"雄乱", trigger:"实验桌出牌阶段主动，整局一次",
    guard:"未发动，存在其他存活者。已废过栏也可发动。",
    cost:"选人前可放弃。确认后废自己全部装备栏与判定区，移除区内牌。", target:"一名其他存活者。",
    read:"p.spent p.life p.equipment p.delays", write:"p.spent p.disabled p.equipment p.noJudge p.delays g.discardPile t.lockedHand",
    steps:[
      ["slots.slotOptions slots.handleSlot slots.closeSlots","slots.雄乱 logSkill slots.封锁","awaken chooseSeat slot discard mark","登记消耗，关闭全栏再禁判定、移走延时牌。将目标写入本回合 lockedHand。"],
      ["filters.longShot rules.extraSlash rules.responses rules.canDeclare filters.retrialCards","-","range quota suppress respond","本回合自己向该人放开距离与额外杀。对方不能用含手牌的响应材料、手牌改判或蛊惑声明，非手牌材料仍按常规检查。"],
    ],
  },
  {
    id:"drlt_congjian", name:"从谏", trigger:"实验桌成为普通锦囊的多个目标之一",
    guard:"结算牌面为锦囊且实际目标数至少二，自己有手牌或装备，另有存活的同牌目标。",
    cost:"可放弃，接受交出一张。", target:"原目标名单中另一人。",
    read:"u.card p.life p.hand p.equipment", write:"p.hand p.equipment",
    steps:[
      ["use.commit slots.adviseTogether slots.handleSlot","slots.从谏 logSkill gift draw","target chooseCard chooseSeat give draw","逐持有者保存目标快照。轮到时检查自有牌与其他存活目标，不筛 @canGift。先给同目标一张牌，自己再摸牌。所给实体为装备类摸 2，其他摸 1。"],
    ],
  },
  {
    id:"twjuxiang", name:"踞襄", trigger:"实验桌其他群势力角色出牌阶段主动，每回合一次",
    guard:"有持有踞襄的其他主将。群将装备区有牌且主将对应栏为空，废除栏也可选。",
    cost:"群将可拒绝，确认贡献一件已装装备。", target:"该主将。",
    read:"p.general g.scenario t.flags p.equipment p.disabled", write:"t.flags p.equipment p.disabled p.storage p.hand",
    steps:[
      ["slots.commander slots.slotOptions slots.handleSlot","slots.踞襄 logSkill flag slots.献装","mode chooseCard mark","由群将选装备，主将播报，先记本回合次数再检查接收栏。"],
      ["slots.handleSlot maneuvers.relocate","gift","slot give equip","废栏则只恢复这一栏，将装备交主将手中，宝物按普通离区清储牌。正常空栏则直接迁移并派发装备事件，完整宝物连储牌一起移动。"],
    ],
  },
  {
    id:"gzbuqu", name:"不屈", trigger:"实验桌进入濒死的求救前，回复后及被断肠时",
    guard:"发动时上限为正且牌堆或弃牌堆非空。存活豁免另限周泰、体力不大于零、创数加体力为 1 且原点数互异。",
    cost:"濒死时可拒绝，回复后有多余创必须移去。", target:"自己。",
    read:"p.hp p.maxHp p.life p.fields p.pressure g.transfers", write:"p.life p.fields g.drawPile g.discardPile g.changes g.stack",
    steps:[
      ["damage.dying defiance.tryDefiance defiance.defiance","distress logSkill defiance.不屈","dying decide pile reveal","预排求救，接受则取顶公开为创，直到创数加体力达到 1 或无牌。拒绝或未能满足豁免则保留原求救。"],
      ["defiance.supported defiance.distinctScars defiance.sustain","-","check prevent record cancel","满足条件只改 life 为 alive，体力不变。写入转移前缀并移除自己的 rescue 和 distress。既有豁免评估可忽略 pressure。"],
      ["damage.heal defiance.defiance defiance.withdrawScars","defiance.移创 distress","chooseCard discard dying","回复后逐张移除多余创，仅一张时自动移除，再复核豁免。断肠撤去全部创，非正体力靠创存活者重入濒死。"],
    ],
  },
  {
    id:"huashen", name:"化身", trigger:"实验桌开局及自己回合的开始与收尾，含额外回合",
    guard:"首位化身持有者，池为编译的 roster 和 trials，排除场上原将、已持有及无可借技能者。",
    cost:"开局必选，其后有当前化身可保留。", target:"自己私有化身集合中的一个武将与一项技能，排除激将、护驾和救援。",
    read:"g.scenario g.masks p.general p.mask p.life p.faceDown", write:"g.rng g.masks p.general p.mask",
    steps:[
      ["masks.openingMasks masks.available masks.add masks.mask","mask.开局","random private chooseCard","开局不重复抽两将，私有列表按将和可借技能展开。"],
      ["game.begin masks.mask masks.revealable masks.dropMask","mask.回合开始 mask.回合结束 mask.亮出 mask.保留","option mode grant expire","先预排收尾，翻面跳回合时只省略开始选择。窗口执行时须存活且仍有化身。保留仅关窗。亮出时重查持有，性别和势力取自所选化身，技能为原将技能加所选一技，不累加旧借技。断肠还原原将。"],
    ],
  },
  {
    id:"xinsheng", name:"新生", trigger:"实验桌化身主人受到实际伤害后，按点",
    guard:"本人的化身册存在且未断肠，结算时存活、有新生且仍有可抽武将。",
    cost:"每一点可单独放弃。", target:"自己的私有化身册。",
    read:"g.masks p.life p.silenced g.scenario", write:"g.masks g.rng",
    steps:[
      ["reactions.wounded masks.invite masks.mask masks.add","mask.新生","count decide private random","先按实际伤害增加 owed。逐点询问，每次都减一，接受才无放回抽一将并播报。无候选、失去技能或不再存活直接冲销该批剩余额度。"],
    ],
  },
  {
    id:"xinfu_guhuo", name:"蛊惑", trigger:"实验桌可用牌或可响应时，每回合限一次声明",
    guard:"本回合未写 oath，手牌未封锁，有合法声明。仅基本和普通锦囊，共用目标、次数、距离和响应校验，不允许重铸。",
    cost:"扣置前可撤回，确认后支付一张手牌，即使被揭伪也用掉次数。", target:"声明的牌与目标，按回合座起询问自己外没有缠怨者。",
    read:"g.prompt g.oath t.number t.lockedHand p.hand p.resent", write:"g.prompt g.oath g.veil p.hand g.resolving g.discardPile p.resent",
    steps:[
      ["rules.canDeclare rules.declarations bluff.beginBluff bluff.bluff","bluff.声明 bluff.撤回 bluff.扣置","private chooseCard convert target pay","先选实体再选声明和目标，两处撤回均还原原 prompt。扣置时写 pending 并将材料移至处理区，仅公布声明。"],
      ["bluff.challenge bluff.bluff bluff.use movement.move","bluff.信任","decide private play respond","逐人信任缩短队列。无人质疑置 trusted 和 veil，按声明预付提交或响应，不二次扣牌，原牌离开处理区清面纱。"],
      ["bluff.bluff bluff.use responses.ask","bluff.质疑 resume","reveal check grant cancel continue","首名质疑即终止轮询，公开原名核真。真则质疑者获缠怨、声明继续。假则结清材料，主动回出牌，响应重新询问原请求。"],
    ],
  },
  {
    id:"chanyuan", name:"缠怨", trigger:"实验桌质疑真实蛊惑后，后续质疑资格和技能查询",
    guard:"质疑者 resent 为真。压制其余技能的条件是体力恰好为 1。",
    cost:"强制。", target:"质疑者自己。",
    read:"g.oath p.resent p.hp p.silenced", write:"p.resent",
    steps:[
      ["bluff.bluff loadout.has loadout.muted loadout.publicSkills maneuvers.silence","bluff.质疑","grant suppress check expire","真声明给质疑者置 resent，之后不入质疑队列。体力为 1 时只保留缠怨，离开该值自动恢复其他可用技能。断肠清除此标志。"],
    ],
  },
];
