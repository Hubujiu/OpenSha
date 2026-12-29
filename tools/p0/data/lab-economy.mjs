export const economy = [
  {
    id:"huoshou", name:"祸首", trigger:"实验桌南蛮入侵提交、验证及响应失败",
    guard:"有祸首者免疫，提交时首名活着的祸首持有者成为该次来源。",
    cost:"强制。", target:"南蛮对自己的效果及其对全部受害者的伤害归属。",
    read:"p.life u.actor u.card u.materials g.stack", write:"g.stack d.source",
    steps:[
      ["use.commit invasion.openRaid","invasionEnd","record redirect","以使用者、实体和材料建结算记录，保存来源。无祸首者回退使用者，原使用者仍负责用牌。"],
      ["use.validateTarget invasion.blocksRaid responses.resolveReply invasion.dealer","validate duel damage","prevent redirect damage","验证时持有者免疫。其他人未出杀则回查栈中同牌最近的 invasionEnd，以保存的来源造成普通伤害。"],
    ],
  },
  {
    id:"zaiqixx", name:"再起", trigger:"实验桌自己摸牌阶段主体",
    guard:"有再起且受伤，未被涉猎、庸肆、双雄先行处理。",
    cost:"可选正常摸牌，发动替换本次摸牌。", target:"自己。",
    read:"p.hp p.maxHp g.drawPile g.discardPile", write:"g.drawPile g.discardPile g.resolving p.hp p.hand",
    steps:[
      ["game.phaseBody economy.specialDraw core.drawCount","phaseBody draw logSkill economy.再起","option drawCount","普通路线摸修正后的阶段牌数。再起路线播报后按结算时已损体力加一决定展示数。"],
      ["economy.recoverDraw damage.heal","economy.再起","reserve reveal gain discard heal","取顶至所需张数或耗尽，整组先进入处理区并展示。原花色红桃弃掉，其他入手，最后一次性按红桃数回复。"],
    ],
  },
  {
    id:"twqiushou", name:"酋首", trigger:"实验桌南蛮入侵所有目标结算结束，材料收束前",
    guard:"存在存活主将拥有酋首，本次累计实际伤害大于 3 或受害名单中有人已经死亡。",
    cost:"强制。", target:"全部存活的蜀、群势力角色，含满足条件的主人。",
    read:"d.invasion d.card g.stack p.general p.life g.scenario", write:"g.stack p.hand",
    steps:[
      ["invasion.openRaid reactions.wounded invasion.credit","invasionEnd damage","record count","每笔标有 invasion 的伤害按 card 替换最近同牌帧，追加实际受伤者与伤害量。"],
      ["invasion.closeRaid vm.rule","invasionEnd logSkill draw","mode check draw","按 levy 复查总量和受伤者现时死活，通过则播报，按玩家数组顺序逐人摸 1。同场巨象的收牌先执行。"],
    ],
  },
  {
    id:"juxiang", name:"巨象", trigger:"实验桌南蛮入侵目标验证和整次用牌收尾",
    guard:"有巨象者免疫。收牌限首位存活且不是本次使用者的巨象持有者。",
    cost:"强制。", target:"自己和仍在处理区的该次实体。",
    read:"u.actor u.materials g.resolving p.life", write:"g.resolving p.hand g.stack",
    steps:[
      ["use.validateTarget invasion.blocksRaid","validate","prevent","目标验证时直接免疫南蛮入侵，不开出杀窗口。"],
      ["invasion.openRaid invasion.closeRaid","invasionEnd logSkill gain settle","gain continue","收尾按提交时材料清单筛仍在处理区的实体。有剩余才播报并按原序取得，在原 settle 前完成。"],
    ],
  },
  {
    id:"lieren", name:"烈刃", trigger:"自己用杀对他人造成非传导伤害后，每次一次",
    guard:"双方存活且均有手牌，受伤者无谦节。", cost:"可放弃，接受则双方各拼一张。", target:"本次杀的受伤者。",
    read:"d.slash d.propagated d.source p.life p.hand p.equipment", write:"p.hand p.equipment g.clashes g.discardPile g.rng",
    steps:[
      ["reactions.wounded actions.runTalent actions.compareCards","ability.烈刃 logSkill ability.比点 payment","decide private compare pay","锁定原目标，复核双方手牌。先自己后对方密选，再公开并扣双方牌。没有回合次数键。"],
      ["actions.runTalent use.zoneOptions","ability.夺牌 take","chooseCard random take","严格胜才列目标剩余可取的随机手牌或指定装备，不含判定牌。有候选必须选一项，没有直接结束。"],
    ],
  },
  {
    id:"xingshang", name:"行殇", trigger:"他人死亡，清空死者区域前记录，之后询问",
    guard:"存活持有者与死者不同，死者有手牌或装备。",
    cost:"可放弃，接受即取全部仍可收取者。", target:"死者的手牌与装备实体。",
    read:"p.hand p.equipment p.life g.discardPile", write:"p.hand g.discardPile g.stack",
    steps:[
      ["identity.fall economy.inherit zones.clearZones","economy.行殇","death record","先保存手牌和装备快照，再清区。任务按玩家数组压栈，后压者先有机会。"],
      ["economy.economy economy.recoverCards","economy.行殇 logSkill economy.收取","decide gain","询问前和收取时都筛仍在弃牌堆的原实体，已被他人拿走的不补。"],
    ],
  },
  {
    id:"fangzhu", name:"放逐", trigger:"实际受伤后，每次一个窗口",
    guard:"自己未死亡且有其他存活者，无须伤害来源。",
    cost:"可放弃。", target:"一名其他存活者。",
    read:"p.life p.hp p.maxHp p.faceDown", write:"p.hand p.faceDown",
    steps:[
      ["reactions.wounded economy.economy reactions.reaction","economy.放逐 logSkill draw ability.翻面","chooseSeat draw flip","选择时按自己的当前已损体力决定摸牌数。目标先摸相应张数，之后切换翻面状态，即使摸零也翻面。"],
    ],
  },
  {
    id:"songwei", name:"颂威", trigger:"实验桌其他魏势力角色的判定最终为黑色",
    guard:"存在持有颂威的存活主将，判定者与主将不同且未死。",
    cost:"由判定者选择是否接受。", target:"主将。",
    read:"g.scenario p.general p.life g.resolving", write:"p.hand g.stack",
    steps:[
      ["judge.judgeResult economy.salute economy.economy","judgeResult economy.颂威 logSkill draw","judge face mode decide draw","按最终判定颜色安排判定者的选择，复查主将存活。接受由判定者播报并令主将摸 1。"],
    ],
  },
  {
    id:"haoshi", name:"好施", trigger:"自己摸牌阶段主体，在其他优先摸牌替代未命中时",
    guard:"有好施，分牌由摸完及其反应后的手牌数 N 决定。",
    cost:"可正常摸牌。若选择多摸且 N>5，则必须交出 floor(N/2) 张手牌。", target:"手牌最少的一名其他存活者，并列时自选。",
    read:"p.hand p.life g.rules", write:"p.hand g.stack g.transfers",
    steps:[
      ["economy.specialDraw core.drawCount","draw logSkill economy.好施","option drawCount draw","选择正常数或先播报再摸正常数加二。只有加摸分支安排分配。"],
      ["economy.distribute payment.payment vm.rule","economy.好施 payment gift","count chooseSeat private give","按 halfShare 校验阈值，重排最少手牌者。选人后逐张私选，仅手牌能支付，整组确认后交给同一人。"],
    ],
  },
  {
    id:"dimeng", name:"缔盟", trigger:"自己出牌阶段主动，每回合一次",
    guard:"存在两名其他存活者，双方手牌数之差的绝对值不超过自己的手牌和装备总数。",
    cost:"选人时可放弃，选定两人后须支付等于手牌差的手牌或装备，可为零。", target:"不同的两名其他存活者。",
    read:"p.hand p.equipment p.life t.flags", write:"t.flags p.hand p.equipment g.discardPile g.transfers",
    steps:[
      ["actions.activeTalents economy.canExchange economy.partners economy.economy","economy.缔盟 payment","chooseSeat count pay","先列有可支付配对的第一人，再列第二人并显示费用。选完后按精确数量支付，完成才接续标记、播报和交换。"],
      ["payment.payment payment.exchange","flag logSkill economy.交换","exchange signal","双方全部手牌写移动账再互换手牌数组。获得、失去、失去最后手牌的监听观察交换后结果，不人为制造中途空手。"],
    ],
  },
  {
    id:"zhijian", name:"直谏", trigger:"自己出牌阶段主动，可重复",
    guard:"手牌中有装备，存在对应栏未废且空置的其他存活者。",
    cost:"选择一张手中装备，或放弃。", target:"一名符合对应栏位要求的其他角色。",
    read:"p.hand p.equipment p.disabled p.life", write:"p.hand p.equipment g.resolving",
    steps:[
      ["control.controls control.canPlace control.control zones.equip","control.直谏 logSkill control.置装 draw","chooseCard chooseSeat equip reveal draw","逐个列可行装备与接收者，重验后经处理区直接装入空栏并公开。装备反应后自己摸 1，无普通用牌和替换分支。"],
    ],
  },
  {
    id:"guzheng", name:"固政", trigger:"他人弃牌阶段离开时",
    guard:"有通过 discard 动作记录的 scraps，弃牌人存活，至少一张仍在弃牌堆。",
    cost:"可放弃，接受须返还其中一张。", target:"原弃牌者收一张，自己收余牌。",
    read:"t.scraps g.discardPile p.life", write:"t.scraps p.hand g.discardPile",
    steps:[
      ["game.transition game.enter control.afterDiscard control.control","control.固政","record chooseCard","按当前弃牌动作收集列表，结算时只列仍在弃牌堆的原实体。"],
      ["control.control","logSkill control.回收","gain give expire","复验后清空全组记录，先把所选一张返还，再将仍在堆内的其他原弃牌逐张收归自己。"],
    ],
  },
  {
    id:"qizhi", name:"奇制", trigger:"自己回合使用有目标的非装备牌时",
    guard:"有效目标名单非空，被指定弃牌者不在该名单，有手牌或装备。",
    cost:"可放弃。", target:"任一名单外存活者，可能为自己。",
    read:"u.actor u.card t.seat p.hand p.equipment", write:"t.flags p.hand p.equipment g.rng g.discardPile",
    steps:[
      ["use.commit control.uponSelection control.removeOptions","control.奇制","target chooseSeat chooseCard","冻结实际目标为排除项，直接按持有枚举，不筛 @canDiscard。可明选自己手牌或任一合法装备，他人手牌只有盲选项。"],
      ["control.control","logSkill flag control.弃置 discard draw","mark random discard draw","选定才追加一个奇制标记，盲选在提交后随机。先弃指定牌，再由该失牌者摸 1。"],
    ],
  },
  {
    id:"jinqu", name:"进趋", trigger:"自己结束阶段入口",
    guard:"有进趋且存活。", cost:"可拒绝。选择后手牌需收束到本回合奇制次数。", target:"自己。",
    read:"t.flags p.hand", write:"p.hand g.discardPile",
    steps:[
      ["control.controlPhase control.control payment.payment","control.进趋 logSkill draw control.收束 payment","decide draw count discard","先摸 2，待反应完成后计算当前手牌数减奇制标记数。差额为正才私选精确张数的手牌弃掉，未发动奇制时弃尽。"],
    ],
  },
  {
    id:"jianchu", name:"鞬出", trigger:"自己杀的每个目标开始处理时",
    guard:"持有者存活，目标有手牌或装备，尚未设置 disarmed。",
    cost:"可放弃，发动弃目标一牌。", target:"当前杀目标。",
    read:"u.disarmed u.materials u.card p.hand p.equipment g.resolving", write:"u.disarmed u.unanswerable p.hand p.equipment g.discardPile g.rng",
    steps:[
      ["use.beginTarget control.uponAttack control.removeOptions","target control.鞬出","decide chooseCard","先保存 disarmed=true 的目标续体。拒绝直接按此重入，接受可盲选手牌或明选装备，不筛 @canDiscard。"],
      ["control.control","logSkill control.弃置 discard gain target","random discard suppress gain continue","提交后先弃牌。按所弃牌实体类别判断，即使弃自手牌，装备类也使此杀不可响应。非装备则目标逆序取得仍在处理区的杀材料，再重入目标。"],
    ],
  },
  {
    id:"tiaoxin", name:"挑衅", trigger:"自己出牌阶段主动，本回合一次",
    guard:"存在能攻击到自己的其他存活者。", cost:"可在指定前放弃。", target:"该名他人。",
    read:"t.flags p.hand p.equipment p.life", write:"t.flags p.hand p.equipment g.stack g.discardPile",
    steps:[
      ["control.controls control.challenge control.control rules.canDuel rules.responses rules.threatens","control.挑衅 logSkill flag control.应战","range chooseSeat mark","选定后标记。发起者已失活则停止。通过 canDuel 才按 borrow 枚举对方的杀，复核攻击范围只传 action.card，不传全部材料。"],
      ["control.control effects.resolveEffect use.commit use.zoneOptions","launch control.撤牌 take","slash option take discard","接受则 launch 保留全部材料，非主动且不计杀次数。发起者空城空手、对方拒绝或无合法杀均转撤牌，由发起者盲弃其手牌或指定装备。无可弃牌即止，杀未命中不再索牌。"],
    ],
  },
];
