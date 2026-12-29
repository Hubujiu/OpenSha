export const replies = [
  {
    id:"msgs-2846-classic/sk-2847", name:"精策", trigger:"本人出牌阶段逐次记牌，达到阈值时出现主动结束选项",
    guard:"有效郭淮，当前阶段记下的不同序号数不少于当前 hp，未使用过精策。",
    cost:"选择发动会结束出牌阶段。也可正常结束。", target:"自己。",
    read:"t.phase g.events p.hp t.flags g.revision", write:"t.flags p.hand g.drawPile",
    dormant:["h4a.draw"],
    steps:[
      ["use.commit responses.answer h4a.usedA h4a.replyA msgs-2846.record2846","-","record count","play 均记，respond 只记无懈和闪。每事件序号一次，阶段重入时版本前缀清空。"],
      ["rules.activeSkills msgs-2846.canJingce game.transition msgs-2846.jingce","-","decide draw signal","实际 activate 单独分流。同步标记并摸 2，随后派发出牌阶段结束时，无 resume。普通 end 不自动询问。"],
      ["h4a.endA h4a.stepA","h4a.draw","decide","保留的接受或放弃分支可调用 jingce，当前宿主没有调用 endA，不能将其算成第二个发动窗口。"],
    ],
  },
  {
    id:"msgs-1642-classic/sk-1664", name:"司敌", trigger:"自己使用或打出闪，或自己回合中他人用闪。另在他人出牌阶段主体前",
    guard:"曹真有效。储牌需有可取牌且事件序号未处理。扣次数需自己有附牌且对应 phaseBody 未写 sidiDone。",
    cost:"两次均可拒绝。扣次数消耗一张自己的附牌。", target:"储于自己，他人出牌时影响当前座。",
    read:"g.events g.sequence g.drawPile g.discardPile p.fields t.phase t.seat t.flags", write:"p.fields g.drawPile g.discardPile t.flags g.stack",
    steps:[
      ["h4a.usedA h4a.replyA judge.judgeResult h4a.dodgeA msgs-1642.afterDodge","judgeResult h4a.store","listen decide record","最新 play 或 respond 的有效行为是闪，八卦阵红判也直接通知。复核序号，放弃也消耗本次机会。"],
      ["msgs-1642.store1642","h4a.store","reserve pile","同意才取顶牌，经处理区置于自己附牌区。"],
      ["game.advance h4a.windowA msgs-1642.reduction1642 msgs-1642.reduce1642 events.attackBudget rules.slashBudget","phaseBody h4a.reduce","chooseCard discard quota","他人出牌时封闭当前窗口。选一张则弃掉并记 sidi/1642，出牌阶段基础杀额度减 1 至少为 0。实际查询看标记是否存在，不按个数多扣。"],
    ],
  },
  {
    id:"msgs-3300-classic/sk-3301", name:"峻刑", trigger:"自己出牌阶段主动，阶段一次",
    guard:"有效满宠，无 manDecision，有可自弃手牌和存活他人。",
    cost:"至少一张不同手牌，指定目标前可取消。", target:"另一名存活者，由该人决定后果。",
    read:"p.life p.hand t.flags g.revision g.manDecision", write:"t.flags g.manDecision p.hand g.discardPile p.faceDown",
    steps:[
      ["rules.activeSkills h4a.startJun h4a.stepA msgs-3300.junCards msgs-3300.junxing","selectSkill h4a.select h4a.charge payment","chooseCard chooseSeat pay","逐张选择，选满一张即能指定目标。复核后记阶段使用及原始牌组，同步一次支付。"],
      ["h4a.replyMenu msgs-3300.replies3300 msgs-3300.reply3300 status.statusChange","h4a.reply payment","private discard flip draw expire","目标可弃一张类别未出现在原组中的可弃手牌，延时算锦囊。否则目标翻面并摸原组张数。处理先删除待答，原组不再扣费。"],
    ],
  },
  {
    id:"msgs-3300-classic/sk-3302", name:"御策", trigger:"栈顶为自己的正伤害 afterDamage 基础帧",
    guard:"有效满宠，无其他待答，自己有手牌，伤害来源仍存活，当前帧未写 yuceDone。",
    cost:"可放弃，发动仅展示一张手牌。", target:"来源回答，拒弃时由满宠受益。",
    read:"g.stack g.manDecision p.hand p.life g.revision", write:"g.stack g.manDecision p.hand p.hp g.discardPile",
    steps:[
      ["game.advance h4a.windowA msgs-3300.yuceCards msgs-3300.yuce","afterDamage h4a.show","decide reveal record","即使放弃也替换原帧写 yuceDone。展示时记展示实体和伤害来源，不移牌。"],
      ["h4a.replyMenu msgs-3300.replies3300 msgs-3300.reply3300","h4a.reply payment heal","private discard heal expire","来源可支付一张其他类别的可弃手牌，延时并入锦囊。未支付则满宠回复 1。清待答，之后原伤害帧继续。"],
    ],
  },
  {
    id:"msgs-3170-classic/sk-3173", name:"千驹", trigger:"每次计算出向距离，另在 damage、loseHp 事件后播报",
    guard:"身份局曹休有效。", cost:"无。", target:"自己到他人的距离。",
    read:"p.life p.hp p.maxHp p.general", write:"g.events",
    steps:[
      ["rules.distances msgs-3170.lostB","-","distance count","按当前 max(0,maxHp−hp) 逐点减出向距离，最小 1。回复后查询自动反映新数值。"],
      ["zones.emit msgs-3170.horse","-","announce","受到伤害或失去体力后若仍有伤，发布技能事件，不额外累加距离标记。"],
    ],
  },
  {
    id:"msgs-3170-classic/sk-3174", name:"倾袭", trigger:"未 accepted 的 applyDamage，曹休造成直接杀伤害前",
    guard:"来源有效，有实际武器，目标为存活他人，正伤害且未传导。N 取武器实体的 value。",
    cost:"曹休可拒绝。发动后由目标决定是否弃 N 张可自弃手牌。", target:"被杀者和曹休当前武器。",
    read:"d.source d.target d.slash d.damage d.propagated p.equipment p.hand g.sequence", write:"g.stack d.damage p.hand p.equipment g.discardPile",
    steps:[
      ["effects.resolveEffect h4b-cao-xiu.beforeCaoXiu msgs-3170.weaponBill","applyDamage caoXiu.collect","decide count private","放弃以 accepted 续原伤害。接受后目标有足量手牌才提供逐张私选，随时可改选伤害加一。"],
      ["h4b-cao-xiu.caoXiuStep msgs-3170.assault","caoXiu.bill applyDamage","pay discard damageValue continue","复核事件序号、武器和全组。未付则原伤害加 1。支付则先压回原伤害，再依次弃目标手牌及曹休武器，弃牌反应先走。两种续算都置 accepted。"],
    ],
  },
  {
    id:"msgs-14393-classic/sk-14394", name:"灌沙", trigger:"自己出牌阶段，主动替代正常结束",
    guard:"有效势娄圭，未消耗，全部手牌和装备共 N>0，当前摸牌堆至少 N 张基本牌。",
    cost:"限定一次，弃尽 N 张牌并结束出牌阶段。", target:"自己。",
    read:"p.hand p.equipment p.spent g.drawPile g.sequence", write:"p.spent p.hand p.equipment g.drawPile g.discardPile g.rng t.flags",
    steps:[
      ["lou-runtime.louActive msgs-14393.sandCards game.transition","-","check signal","特殊 activate 先派发出牌阶段结束时，不安排 resume，随后按当前序号执行灌沙。"],
      ["msgs-14393.guansha msgs-14393.pickPile rules.turnLimit","-","pay discard random search gain limit","写 spent 后整组弃置，连续随机检索 N 张基本牌入手，维持未取牌序。所得牌每个不同牌名写一次标记，自己本回合手牌上限按标记数增加。"],
    ],
  },
  {
    id:"msgs-14393-classic/sk-14395", name:"急御", trigger:"自己出牌阶段主动，首次取得的牌用尽后可再发动一次",
    guard:"势娄圭有效，技能键未锁，有可自弃的手牌。",
    cost:"弃一张手牌，可在选择时放弃。", target:"自己，从当前摸牌堆找牌。",
    read:"t.flags p.hand g.drawPile g.lou14393 u.card u.materials", write:"t.flags p.hand g.discardPile g.drawPile g.lou14393 g.rng",
    steps:[
      ["game.transition lou-runtime.activateLou lou-runtime.stepLou msgs-14393.louCosts","resume lou","chooseCard discard mark","先保留 resume。检查所选实体和时序，锁本次机会并弃置。"],
      ["msgs-14393.jiyu14393 msgs-14393.pickPile","-","search random gain record","基本、锦囊、装备三类排除所弃类别，延时算锦囊。每个其余类别各随机取一张，缺类不补。首次至少取一张才登记实际 ID。"],
      ["use.commit msgs-14393.used14393 game.begin","-","listen expire quota","以实际用牌材料从记录中移除，全部用完才清使用键并写 second。再次发动不再登记，普通弃置不算使用，换回合清记录。"],
    ],
  },
  {
    id:"msgs-2731-classic/sk-2746", name:"慎断", trigger:"自己的黑色基本手牌进入弃牌堆并出现 discard 或带实体的弃置型 take",
    guard:"有效韩浩史涣，仍在弃牌堆，有当回合事件和移动凭据或已登记序号，允许使用兵粮寸断。",
    cost:"可放弃。接受以这张刚弃的牌作为材料。", target:"没有同名判定牌且未被禁止的存活他人，候选不检查距离。",
    read:"g.events g.transfers g.discardPile t.phase t.flags p.delays", write:"t.flags g.hanSupplies g.discardPile p.hand g.resolving p.delays",
    steps:[
      ["zones.emit h4b-han.eventHan h4b-han.endHan msgs-2731.supplyTargets","han.supplyAsk","listen record delay","按事件和实体登记。自己的弃牌阶段暂缓，进入结束阶段再按原 discard 顺序询问，其余时机直接入栈。"],
      ["h4b-han.hanStep msgs-2731.supply use.commit","han.skipSupply han.supply","decide chooseSeat convert play","无候选或放弃清实体待办。接受后重验目标，记录牌与目标，将原牌从弃牌堆临时移回手牌并立即作为兵粮寸断提交，不额外触发获得牌。"],
    ],
  },
  {
    id:"msgs-2731-classic/sk-2747", name:"勇略", trigger:"他人未跳过的判定阶段主体，原判定任务已入栈",
    guard:"有效韩浩史涣，回合座在攻击范围内且有可弃判定牌，本回合尚未发动。",
    cost:"可放弃，接受须弃对方一张判定牌。", target:"当前回合座。",
    read:"p.delays p.life t.phase t.skipped t.flags g.sequence g.events", write:"p.delays g.discardPile t.flags g.stack p.hand",
    steps:[
      ["game.phaseBody h4b-han.phaseHan msgs-2731.raidCards msgs-2731.raid","judge han.raid","range chooseCard discard mark","选定后重验，记本回合已用，弃指定延时实体并发弃置型 take。"],
      ["h4b-han.hanStep msgs-2731.raid msgs-2731.finishRaid","launch han.resolve draw","slash check draw","能决斗且使用、目标许可通过则先用无材料杀。续体按启动序号检查其后是否有任何来源为自己的 damage 事件。没有则摸 1，包括不能出杀的情况。"],
    ],
  },
  {
    id:"msgs-1532-classic/sk-1549", name:"瑰藻", trigger:"进入结束阶段时回查本回合强制弃牌",
    guard:"有效孙资刘放，弃牌阶段未跳过，scraps 至少两张且实体原花色全不同，未用。",
    cost:"可放弃。", target:"自己。",
    read:"t.skipped t.scraps t.flags p.hp p.maxHp", write:"t.scraps t.flags p.hand p.hp",
    steps:[
      ["game.transition game.enter h4c-sun-liu.endDiscardSunLiu msgs-1532.mayGui","phase sunLiu.gui","record check face","仅按 discard 动作收集，技能支付或其他弃牌不会自动计入。结束阶段重验整组花色。"],
      ["h4c-sun-liu.sunLiuStep msgs-1532.guizao","sunLiu.gui draw heal","option mark draw heal","摸 1 或在受伤时回复 1，确认才写使用标记。"],
    ],
  },
  {
    id:"msgs-1532-classic/sk-1550", name:"讥谀", trigger:"自己出牌阶段主动，按目标限制并可连续发动",
    guard:"有效孙资刘放，未触发 jiyu/stop。首次可选任一能自弃手牌的存活者，追加时排除已选目标。",
    cost:"选人前可放弃，随后目标必须自弃一张手牌。", target:"可选自己，花色封锁作用于技能主人。",
    read:"t.flags p.hand p.life t.phase", write:"t.flags p.hand g.discardPile p.faceDown p.hp",
    steps:[
      ["skills.selectSkill h4c-sun-liu.activateSunLiu h4c-sun-liu.sunLiuStep msgs-1532.jiyuTargets","selectSkill sunLiu.discard","chooseSeat private chooseCard","由目标私选一张可自弃手牌，确认时再验身份、目标与实体。"],
      ["msgs-1532.jiyu status.statusChange","sunLiu.discard loseHp","discard mark flip loseHp","记目标与所弃花色，实体落弃牌堆。若黑桃则主人先翻面，再令弃牌者失去 1 体力。"],
      ["msgs-1532.blocked1532 rules.playChoices rules.responses h4c-sun-liu.phaseSunLiu","-","suppress check expire","出牌及 evade、rescue、borrow、counter 按花色过滤每张材料。若手中不再有未禁且可实际 play 的牌，写停止键。下次进入出牌阶段清停止键。"],
    ],
  },
  {
    id:"msgs-3338-classic/sk-3339", name:"定品", trigger:"本人回合记录牌类，自己出牌阶段可主动",
    guard:"有效陈群，有未记类别的手牌，存在未被 done 限制的存活伤者，无对应待判。",
    cost:"选一张手牌，选目标前可取消，确认才弃。", target:"任一符合条件的伤者，含自己。",
    read:"t.flags p.hand p.hp p.maxHp g.sequence g.resolving", write:"t.flags p.hand g.discardPile g.chenDing g.chenReward g.chenJournal p.faceDown",
    steps:[
      ["zones.emit h4b-chen.eventChen msgs-3338.rememberChen game.enter","-","listen record","记录 play 有效类别、discard 与有 card 的弃置型 take 原类别，延时并作锦囊。进入出牌阶段时有版本前缀的旧标记被清。"],
      ["h4b-chen.activateChen h4b-chen.chenStep msgs-3338.ding chen-judge-ledger.beginChenDing","selectSkill chen.pay chen.ding judgeStart","chooseCard chooseSeat pay judge","选牌与伤者后登记支付、判定待办并弃牌，目标进行定品判定。"],
      ["chen-judge-ledger.chenJudgeStart chen-judge-ledger.chenJudgeSwap msgs-3338.resultB chen-judge-ledger.finishChenReward","swapJudge judgeResult draw","retrial face draw flip","按改判后目标的 printed 判色，记审计条目。黑色才置 done，目标按当前损失体力摸牌并记实际数。红色改为陈群翻面，可触发法恩。"],
    ],
  },
  {
    id:"msgs-3338-classic/sk-3340", name:"法恩", trigger:"发布任一翻面事件或进入连环的 link 事件",
    guard:"陈群有效，事件角色仍存活，事件在本回合且序号、主体与 active 均可回查。",
    cost:"每事件可独立选择，放弃也消耗事件。", target:"该次状态变化者，含自己。",
    read:"g.events t.flags p.life t.number", write:"t.flags p.hand g.stack",
    steps:[
      ["zones.emit h4b-chen.eventChen h4b-chen.chenStep","chen.aid","listen decide","翻正与翻背均可，解除连环不触发。询问前重验持有者与事件角色。"],
      ["msgs-3338.faen","chen.draw draw","mark draw","按事件序号写标记，接受才发布对应 flip 或 link 分支并让该人摸 1。"],
    ],
  },
];
