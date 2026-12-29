export const third = [
  {
    id:"msgs-3990-classic/sk-3991", name:"推锋", trigger:"无 reaction 的 afterDamage 出栈前，及自己准备阶段主体出栈前",
    guard:"身份局李通有效，伤害大于零且有手牌或装备，当前帧未写 lcDone。释放时附牌非空。",
    cost:"一次私选 1 至 min(本次伤害值, 可选数) 张不同手牌或装备，可放弃。", target:"自己。",
    read:"g.stack g.revision p.fields p.equipment p.hand t.phase", write:"g.stack p.hand p.equipment p.fields g.discardPile t.flags",
    steps:[
      ["game.advance li-cheng.damageLC li-cheng.lcStep msgs-3990.options3990 msgs-3990.tuifeng","afterDamage lc.feng","private chooseCard pile record","达到上限自动确认，否则可提前结束。核对 revision 和实体，替换帧加 lcDone，包括放弃。选牌经处理区依次附到自己。"],
      ["li-cheng.phaseLC msgs-3990.prepare3990","phaseBody","discard draw mark","准备时清空并弃掉全部 N 张附牌，同步摸 2N 张，追加 N 个 feng/3990。"],
      ["rules.slashBudget","-","count quota expire","自己回合将标记个数加到基础杀次数，之后仍受 @cardUsable 计算及无限次来源影响。标记随回合重置。"],
    ],
  },
  {
    id:"msgs-3998-classic/sk-3999", name:"设伏", trigger:"自己的结束阶段主体前，及回合外他人出牌后、指向具体目标前",
    guard:"结束时有手牌或装备且阶段帧未处理。引爆要求最后事件为他人 play，使用时序仍在栈上，序号未放过且有效牌名命中尚在附牌区的伏兵。",
    cost:"埋伏时从牌库定义中选未记录的非装备牌名，再扣一张手牌或装备。两步及引爆均可放弃。", target:"自己的一张伏兵与他人的整次用牌。",
    read:"g.revision g.events g.stack p.fields p.hand p.equipment t.seat", write:"g.stack g.lcTraps g.lcPassed p.fields p.hand p.equipment g.discardPile",
    steps:[
      ["li-cheng.phaseLC li-cheng.lcStep msgs-3998.ambushNames msgs-3998.shefu","phaseBody lc.set","option chooseCard private pile","确认或放弃都封闭本阶段帧。确认后牌经处理区扣置，私有记录绑定座位、实体和牌名，公开事件只含分支。"],
      ["use.commit li-cheng.ambushLC msgs-3998.match3998 msgs-3998.traps3998","time target","listen check decide","按玩家顺序找第一位命中者。判定用 def 的名称，询问是否令此牌无效。"],
      ["li-cheng.lcStep msgs-3998.ambush3998","lc.cancel","cancel discard draw record","记录该次序号。接受时移除该使用者与实体对应的所有 target 和除时点 0、1、11 之外的 time，保留原支付及清理。删伏兵、弃实体、发布取消事件，自己摸 1。"],
    ],
  },
  {
    id:"msgs-3998-classic/sk-4000", name:"贲育", trigger:"afterDamage 基础帧出栈前，每次伤害询问一次",
    guard:"有效程昱受正伤，来源存在且存活，帧无 reaction 和 lcDone。X 为来源手牌数，H 为自己手牌数。",
    cost:"可放弃。反击需弃至少 X+1 张可自弃手牌。", target:"补牌给自己，反击指向来源。",
    read:"g.stack g.revision p.hand p.life", write:"g.stack p.hand g.discardPile p.hp",
    steps:[
      ["li-cheng.damageLC li-cheng.lcStep msgs-3998.choices4000","afterDamage lc.ben","count option chooseCard","H<min(5,X) 时仅可补牌。H>X 且能弃超过 X 张时逐张选至确认或全选。其他情况不开窗。"],
      ["msgs-3998.benyu payment.payment","lc.ben payment damage","record draw pay damage","复核材料和版本后封闭帧，放弃也消耗窗口。补到 min(5,X)，或先压入对来源的 1 点普通伤害，再同步支付整组弃牌。"],
    ],
  },
  {
    id:"msgs-3956-classic/sk-3962", name:"天妒", trigger:"自己的判定牌生效后，settle 已在栈中",
    guard:"身份局戏志才有此技能。最后一条 trace 的时点、座位和牌完全匹配，牌在处理区，栈上没有同牌 gain。",
    cost:"可放弃，无额外费用。", target:"自己最终的判定牌。",
    read:"g.trace g.resolving g.stack p.life", write:"g.stack p.hand g.resolving",
    steps:[
      ["judge.judgeResult xi-yang.xyEnvy","judgeResult settle","listen decide","先于界郭嘉及基础天妒询问。选放弃时不入队，按原安排结算判定牌。"],
      ["xi-yang.xyStep msgs-3956.announceEnvy effects.resolveEffect","xy.envy gain","check announce gain","重验凭据后发布本版天妒并压入 gain，在 settle 前获得实体。"],
    ],
  },
  {
    id:"msgs-3956-classic/sk-3963", name:"先辅", trigger:"第一回合准备阶段入口绑定，此后被绑定者实际受伤或回复",
    guard:"未绑定时找首个持有者。同步时持有者仍有效，事件与本回合实际记录相符，事件序号尚未处理。",
    cost:"开局必须选择，以后强制同步。", target:"开局另一名存活角色，之后效果落在戏志才本人。",
    read:"p.life g.events t.number t.phase t.flags g.xi3956", write:"g.xi3956 t.flags p.hp g.stack",
    steps:[
      ["game.enter xi-yang.xyOpen xi-yang.xyStep msgs-3956.chooseAid","xy.open xy.choose","chooseSeat record","排除自己并锁定 actor、target，公开选择分支。"],
      ["damage.damage damage.heal xi-yang.xyHit msgs-3956.mirrorAid","xy.mirror damage heal","listen mark damage heal","按事件序号去重，压入等量无来源普通伤害或等量回复。重新走本人的伤害、濒死及回复路径，伤害可再触发筹策。"],
    ],
  },
  {
    id:"msgs-3956-classic/sk-3964", name:"筹策", trigger:"自己实际受伤，每点一个窗口，救援后复查",
    guard:"有效戏志才且已建立先辅关联，无进行中 plan。匹配本回合伤害事件，已处理点数小于实际伤害量。",
    cost:"每点可放弃一次，放弃也消耗该点。", target:"红色为任一存活座，黑色为任一有合法可弃牌的存活座，均含自己。",
    read:"g.xi3956 g.events t.flags g.drawPile g.discardPile p.life p.hand p.equipment p.delays", write:"t.flags g.xi3956 g.resolving p.hand p.equipment p.delays g.discardPile g.rng",
    steps:[
      ["xi-yang.xyHit xi-yang.xyStep msgs-3956.beginPlan","xy.askPlan xy.judge judgeStart","decide count announce judge","先记录该点，放弃即止。接受后立即发布 judge，若摸牌堆和弃牌堆均空则止于此。否则置 waiting 并压入 judgeStart，沿共用改判链处理。"],
      ["effects.resolveEffect xi-yang.xyResult msgs-3956.planResult judge.judgeResult","judgeResult xy.outcome","face record continue","用处理区最终牌按自己的 printed 判色，先压 outcome，再走判定结果、天妒和收牌。"],
      ["xi-yang.xyStep msgs-3956.finishPlan","xy.finish draw discard take","chooseSeat chooseCard draw discard random expire","红色摸 1，选先辅对象则摸 2。黑色可自弃指定手牌，或弃装备、判定牌、他人随机手牌。校验 canTake，自选手牌另排除鸡肋。无选项或完成后清 plan。"],
    ],
  },
  {
    id:"msgs-4084-classic/sk-4085", name:"啖酪", trigger:"成为目标后，逐个目标的 time 时点 5",
    guard:"自己是锦囊目标，非判定，原 chosen 去重后至少两人且含自己。栈内尚有 actor、card、target、as 匹配的 target。",
    cost:"可放弃。", target:"只对自己的这一个目标帧生效。",
    read:"u.actor u.card u.target u.as u.judging u.chosen g.stack", write:"g.stack p.hand g.drawPile",
    steps:[
      ["use.commit effects.resolveEffect xi-yang.xyTrick msgs-4084.mayDanlao","time xy.askTrick","target decide","按原始名单判多目标，先前已有目标无效也不缩减该名单。入窗前重验。"],
      ["xi-yang.xyStep msgs-4084.danlao","xy.avoid target","cancel draw","同意时再验并删除最后一个匹配目标帧，发布技能，同步摸 1。其他目标照常执行。"],
    ],
  },
  {
    id:"msgs-4084-classic/sk-4086", name:"鸡肋", trigger:"自己受伤有来源时，每次事件一次",
    guard:"自身和来源仍存活，事件序号、伤害值、回合、双方与记录相符，事件未处理。",
    cost:"可声明基本、锦囊、装备之一或放弃。", target:"来源手牌中的相应实体材料，延时计入锦囊。",
    read:"g.events t.number t.flags p.life p.hand g.scenario", write:"t.flags",
    steps:[
      ["xi-yang.xyHit xi-yang.xyStep msgs-4084.jilei","xy.askBan xy.ban","option mark","无论接受与否均消耗本次事件。选择类别时按回合、来源和类别去重写禁用键。"],
      ["msgs-4084.jileiBlocked rules.responses rules.playChoices rules.discardOptions xi-yang.xyStep","-","suppress limit expire","逐张过滤出牌及响应材料，弃牌预算排除禁牌并保证上限至少为不可选手牌数，筹策自弃也过滤。已装备牌不匹配。仅对接入此检查的路径生效，随回合失效。"],
    ],
  },
  {
    id:"msgs-3776-classic/sk-3777", name:"安东", trigger:"首次 applyDamage，伤害正式落地前",
    guard:"自己为正伤害目标，来源是存活的另一人，技能有效，未标 accepted。",
    cost:"自己先决定是否发动，发动后改由来源二选一。", target:"伤害来源的手牌或本次伤害。",
    read:"d.source d.target d.damage p.life p.hand g.sequence", write:"p.hand t.flags g.stack",
    steps:[
      ["effects.resolveEffect du-zhong.dzBefore du-zhong.dzStep msgs-3776.canAndong","applyDamage dz.answer","decide option continue","放弃或回答时条件失效，以 accepted=true 续原伤害，避免再问安东。"],
      ["du-zhong.dzStep msgs-3776.preview3776 msgs-3776.andong","dz.inspect dz.take applyDamage","private take gain","来源选择查看时，仅给杜畿看完整手牌。确认后先压回原伤害，再取走来源当前全部红桃手牌，即使无红桃也继续伤害。"],
      ["msgs-3776.andong rules.discardOptions","dz.prevent","prevent mark limit","来源选择防止时不再压回伤害，记 andong/来源。本回合弃牌预算排除红桃手牌并按张数增加内部额度，公开上限不变。洛神豁免分支优先。"],
    ],
  },
  {
    id:"msgs-3776-classic/sk-3778", name:"应势", trigger:"自己出牌阶段入口，挂酬者实际受杀伤害后或死亡时",
    guard:"杜畿有效，尚无 duReward 且本回合未用。领取要求来源和挂酬者存活，酬仍附着。死亡收回要求杜畿仍有效。",
    cost:"可放弃，发动需将全部红桃手牌和装备作为酬。领取者也可放弃。", target:"另一名存活者挂酬，造成杀伤害者可得酬。",
    read:"t.flags t.phase p.hand p.equipment p.fields g.duReward d.slash d.source p.life", write:"g.duReward t.flags p.fields p.hand p.equipment g.transfers",
    steps:[
      ["game.enter du-zhong.dzPhase du-zhong.dzStep msgs-3776.bountyCards msgs-3776.post3776","dz.play dz.post","chooseSeat pile reveal mark","确认后记录 owner、holder 和具体 ID，逐张经处理区移至目标附牌并公开。"],
      ["damage.damage du-zhong.dzAfter msgs-3776.claimable msgs-3776.claim3776","dz.reward","chooseCard gain expire","按伤害次而非点数，来源选一张尚在的酬入手，最后一张领取后删除登记。"],
      ["identity.fall du-zhong.dzDeath msgs-3776.recover3776","-","death gain expire","挂酬者已死亡时先删除登记，将仍附着的剩余酬全部收归杜畿。"],
    ],
  },
  {
    id:"msgs-263-classic/sk-264", name:"权计", trigger:"自己实际受伤后每点一次，另有手牌上限查询",
    guard:"身份局钟会，存活、明置且未失效。核对当回合真实伤害序号、点索引及唯一待存凭据。",
    cost:"每点可独立放弃。接受后如有手牌必须置一张。", target:"自己。",
    read:"g.events p.concealed p.silenced p.life p.hand p.fields t.flags g.quanPending", write:"t.flags g.quanPending p.hand p.fields",
    steps:[
      ["damage.damage du-zhong.dzAfter du-zhong.dzStep msgs-263.quanji","dz.quan dz.drawOne","decide count draw record","逆序压栈使第 0 点先执行。同意才记伤害与点索引，摸 1，有手牌则绑定自己及当前 sequence。"],
      ["msgs-263.store263","dz.store","chooseCard pile expire","复核待存序号和手牌，清待存，将所选的一张经处理区附作权。"],
      ["rules.turnLimit","-","limit count","非 training 的实际查询直接按钟会版本加全部 fields 数，随后可经 @handLimit 修正。此处不再检查技能状态。"],
    ],
  },
  {
    id:"msgs-263-classic/sk-265", name:"自立", trigger:"自己准备阶段入口",
    guard:"有效钟会，至少三张附牌，spent 中无本技能。",
    cost:"强制觉醒并减 1 点体力上限。", target:"自己，受伤时可选回复，否则只有摸牌。",
    read:"t.phase p.fields p.hp p.maxHp p.spent", write:"p.spent p.hand p.maxHp p.hp g.stack",
    steps:[
      ["du-zhong.dzPhase du-zhong.dzStep msgs-263.canZili msgs-263.zili","dz.prepare dz.draw dz.heal","awaken option grant","选择后复核序号与受伤条件，先写 spent 并发布，成为排异的准入凭据。保留权。"],
      ["msgs-263.zili effects.resolveEffect","heal loseMaxHp","draw heal loseMaxHp","先压入减上限，再同步摸 2 或压入回复 1，故两条路径都先领取收益再处理减上限。"],
    ],
  },
  {
    id:"msgs-263-classic/sk-273", name:"排异", trigger:"自立后自己出牌阶段的主动菜单",
    guard:"自立技能有效且已写消耗键，排异未被 withheld，仍有权，本回合未使用。",
    cost:"选一张权弃掉，可在确认前放弃。", target:"任一存活者，包括自己。",
    read:"p.spent p.withheld p.fields p.hand t.flags p.life", write:"t.flags p.fields g.discardPile p.hand p.hp",
    steps:[
      ["rules.activeSkills skills.selectSkill du-zhong.dzCan du-zhong.dzActivate msgs-263.canPaiyi","selectSkill","check chooseSeat chooseCard","逐一列出权与存活座的组合。"],
      ["du-zhong.dzStep msgs-263.paiyi","dz.expel damage","pay discard draw count damage","确认后记已用，弃权，目标同步摸 2。此时目标手牌严格多于自己才追加自己对其 1 点普通伤害，否则仅发布补给分支。"],
    ],
  },
];
