export const windows = [
  {
    id:"msgs-3004-classic/sk-3641", name:"良助", trigger:"当前回合角色在其出牌阶段实际回复体力后",
    guard:"精确绑定的 SP 孙尚香存活明置、尚未觉醒，无同类待答。最后 heal 序号新于 cursor，回复量正且与体力账本末项相符。",
    cost:"自己摸一、回复者摸二、放弃三选一。", target:"自己或本回合回复者，两者可为同一人。",
    read:"g.events g.changes g.sequence t.seat t.phase p.life", write:"g.h108a p.hand g.drawPile",
    steps:[
      ["damage.heal h108a.aidWindow h108a.liangzhu","-","listen check record","先用 pass 路径消耗当前事件序号并保留 aid 凭据，避免跨命令时事件改变或重复结算。"],
      ["game.advance h108a.sunWindow h108a.sunAnswer","sun.self sun.patient sun.pass","option expire","在下一个栈任务之前询问。回答先删除 offer，pass 不再产生效果。"],
      ["h108a.award","-","draw record","self 同步摸 1。patient 令当前回合座摸 2，只有手牌数实际增长才把此座去重追加到 patients。"],
    ],
  },
  {
    id:"msgs-3004-classic/sk-3642", name:"返乡", trigger:"自己未跳过的准备阶段入口，最后一条事件是匹配的 phase",
    guard:"未觉醒，patients 中至少一名仍为 alive 且 hp<maxHp。", cost:"强制觉醒一次。", target:"自己。",
    read:"g.h108a g.events g.transfers p.life p.hp p.maxHp", write:"g.h108a p.spent p.maxHp p.hp g.changes",
    steps:[
      ["game.enter h108a.prepare h108a.fanxiang","phase","check awaken gainMaxHp","写入新上限和 sk-3642 消耗键，发布上限增加 1 及账本变化。"],
      ["h108a.fanxiang damage.heal loadout.has loadout.learned","-","heal grant suppress record","同步回复 1，再置 awake，记当前 revision 与最后移动索引。良助失效，获得本版 sk-3007 枭姬，之前的装备损失不补触发。"],
    ],
  },
  {
    id:"msgs-3004-classic/sk-3007", name:"枭姬", trigger:"觉醒后 advance 轮询新的装备离区账目",
    guard:"精确绑定且 awake，移动源为自己的装备区，目的不同。按 revision 和索引只处理新项。",
    cost:"每条独立选择摸牌或放弃。", target:"自己。",
    read:"g.h108a g.revision g.transfers p.spent", write:"g.h108a p.hand g.drawPile",
    steps:[
      ["game.advance h108a.sunWindow h108a.xiaoji","-","listen record continue","没有待答时扫描从上次损失游标之后的移动。先逐条消费凭据，保留剩余 losses，再开 loss 窗口。"],
      ["h108a.sunAnswer h108a.rewardLoss","sun.draw sun.pass","decide expire announce draw","消耗一次询问。同意才发布 sourceId=derived 的技能事件并直接摸 2，否则继续余下条目。不同于基础规则 4。"],
    ],
  },
  {
    id:"msgs-2797-classic/sk-2833", name:"急盟", trigger:"自己出牌阶段开始，phaseBody 入栈后",
    guard:"身份局邓芝，匹配当前阶段事件、序号及绑定。阶段内未用，目标有可取的手牌或装备。",
    cost:"可放弃。取牌后必须交还 min(当前体力, 自己可赠牌数) 张。", target:"另一名存活者，交还对象固定为该人。",
    read:"t.phase g.sequence p.hp p.hand p.equipment g.rules", write:"g.h108b p.hand p.equipment g.rng g.transfers",
    steps:[
      ["game.enter deng.dengPhase h108b.pactB","deng.pact","chooseSeat chooseCard random take","选择装备实体或盲选手牌，复核 canTake。标记已用，取一张入手并记 take，盲取不公布 ID。"],
      ["deng.dengStep h108b.choicesB h108b.answerB","deng.return","private pay give expire","取后重算可赠数，含新牌。正数时只给本人逐张选，复核深度、时序、数量和不重复后整组交还并清 pending。"],
    ],
  },
  {
    id:"msgs-2797-classic/sk-2834", name:"率言", trigger:"自己未跳过的弃牌阶段入口",
    guard:"至少两张手牌，其他存活者有手牌或装备，执行时核对可赠性、当前阶段事件与未使用记录。",
    cost:"可放弃，启动后公开全部手牌。", target:"指定一名其他角色，由对方自己选一张可赠手牌或装备。",
    read:"p.hand p.equipment t.phase g.sequence", write:"g.h108b g.events p.hand p.equipment g.prompt",
    steps:[
      ["deng.dengPhase h108b.revealB","deng.reveal","chooseSeat reveal record","记本回合已发动，逐张发布自己的 reveal。创建 give 待答，付款人是指定角色。"],
      ["deng.dengStep h108b.choicesB h108b.answerB game.resume","deng.give phaseBody","private chooseCard give limit","仅付款人看到合法选择，必交一张，移入邓芝手牌后清 pending。回到弃牌主体才计算需弃张数。"],
    ],
  },
  {
    id:"msgs-2468-classic/sk-2469", name:"翊赞", trigger:"生成主动、打出及救援材料，提交带 via 的合法动作时计数",
    guard:"精确绑定赵统赵广、未死明置且 gate 通过，未被 lockedHand 锁定。仅选本局有定义的基本牌名。",
    cost:"未觉醒用两张不同的手牌或装备，至少一张基本牌。觉醒后只用一张基本牌。", target:"由视为的牌面及当前 play 或响应请求确定。",
    read:"p.hand p.equipment t.lockedHand g.h108c g.scenario", write:"g.h108c g.resolving p.hand p.equipment g.events",
    steps:[
      ["game.begin h108c.startYizan h108c.yizanForms rules.materials","-","convert chooseCard","枚举材料与各基本牌名的组合，身份桌双牌逆序并附精确 via，和丈八蛇矛等相同牌面区分。"],
      ["rules.playChoices rules.responses rules.sameAction","-","target range quota check","按支付后装备、目标、权限及需求过滤。动作匹配校验 via、as 和材料顺序。仅打开菜单不计数。"],
      ["game.transition h108c.recordYizan use.commit responses.answer","-","count announce pay play respond","合法 play 或 respond 才先将 uses 加 1 并播报，再走正常付款及用牌或响应。每个动作计一次。"],
    ],
  },
  {
    id:"msgs-2468-classic/sk-2470", name:"龙渊", trigger:"本人未跳过的准备阶段入口",
    guard:"精确绑定，有匹配的阶段事件和当前序号，无待答，未觉醒且翊赞 uses≥3。", cost:"强制一次，不扣体力或上限。", target:"本人的翊赞材料要求。",
    read:"g.h108c g.events t.seat t.phase", write:"g.h108c g.events",
    steps:[
      ["game.enter h108c.awaken h108c.phase","phase","check awaken","达到第三次时不即时转换，准备阶段核验后发布龙渊并置 awake=true。"],
      ["h108c.yizanForms","-","convert pay","之后只枚举单张且含基本牌的集合。继续保留翊赞的途径标识和使用计数。"],
    ],
  },
  {
    id:"msgs-13406-classic/sk-13408", name:"进讨", rules:[134081,134082,134083,134084], mixed:true,
    trigger:"杀范围与次数查询，及本人出牌阶段每次单体杀提交",
    guard:"范围和次数由技能订阅且 owner=actor 控制。原生部分另查身份局精确版本、初始键、存活明置、当前座及 play。",
    cost:"自动，杀照常支付。", target:"本人普通、火、雷杀及前两次提交的全部目标。",
    read:"p.general g.rules t.seat t.phase t.flags", write:"t.flags u.unanswerable u.bonus g.events",
    steps:[
      ["h109-binding.jinRules rules.allowedRange rules.slashBudget","-","range quota","前三条各按一个牌名固定 @targetInRange=1，未改通用攻击范围。134084 对 @cardUsable 加 1。"],
      ["use.commit h109-binding.jinTao","-","count mark","按 flags 同键个数判第几张，强制使用也计。只在前两张追加键并发布事件，一次提交只记一次。"],
      ["use.applyCard game.enter","apply hit","respond damageValue expire","第一张写 unanswerable，生效时直入 hit。第二张在原 bonus 上加 1。之后不再改写。进入下一出牌阶段清对应旗标。"],
    ],
  },
  {
    id:"msgs-12409-classic/sk-12410", name:"奔袭", trigger:"本人出牌阶段开始支付，本阶段首张基本牌或普通锦囊提交与收尾",
    guard:"明置存活的界吴懿有手牌或装备，支付按 openingRevision 与当前回合复核。", cost:"自选 X≥1 张手牌或装备弃置。确认前可取消。", target:"本人到其他人的距离及首张符合牌的至多 X 名额外目标。",
    read:"p.hand p.equipment g.revision u.target u.extra d.card", write:"g.raid p.hand p.equipment g.discardPile g.drawPile",
    steps:[
      ["pilot-windows.pilotPhase raid-window.startRaid raid-window.raidStep benxi.benxi rules.distances","raidPay payment resume","chooseCard pay discard distance","逐张累积不重复实体。放弃删除 raid，确认整组支付后写入 reduction=X。本出牌阶段从自己出发的距离减 X，最低为 1。"],
      ["use.commit raid-window.captureRaid benxi.extend","raidFinish","record target range","在扣次离区前锁首张基本或锦囊的序号和实体，先压收尾。按原合法用牌过滤或为 draw、recover 枚举，排除本人且支付后距离须为 1。无候选也消耗首张。"],
      ["raid-window.raidStep use.scheduleRaid","raidAim time target","chooseSeat continue","按座位去重，可提前完成。借刀以目标与受害人配对。合并原目标后按当前回合座起的顺序独立排程，不重复付款。"],
      ["damage.damage raid-window.raidStep benxi.finish game.phaseBody game.begin","raidFinish","count draw expire","未收尾时累加相同 card 的实际伤害。回到对应 useSeq 且仍有效时至多结算一次，正值直接摸 5。弃牌主体或新回合删除 raid。"],
    ],
  },
  {
    id:"msgs-17464-classic/sk-17496", name:"裨阙", trigger:"本人出牌阶段主动",
    guard:"有其他存活者，明置可发动且无重叠的裨阙或忠纯待答。playId 未用。", cost:"查看前可取消。提交查看即耗次，之后可以不交牌。", target:"一名其他存活角色。",
    read:"t.flags p.hand g.revision g.rules", write:"g.guo t.flags p.hand g.drawPile",
    steps:[
      ["guo-pilot.guoMenu guo-pilot.resolveGuo msgs-17464.viewBique","selectSkill guo.view","chooseSeat private mark","选人之前不公开手牌。提交时发布 view 并记本阶段，只有自己看到对方手牌。"],
      ["guo-pilot.gift msgs-17464.biqueChoice msgs-17464.giftBique","guo.gift guo.send","chooseCard give","只能送对方原手牌没有的牌名，属性杀归为杀。按批次复核，允许同名不同实体。空送直接结束，否则逐张交付并汇总获得牌后事件。"],
      ["msgs-17464.refillBique","guo.refill","decide draw expire","可补至送出牌的不同规范牌名数。清待答，接受才按正差额摸牌。"],
    ],
  },
  {
    id:"msgs-17464-classic/sk-17498", name:"忠纯", trigger:"登记当回合弃置，任一角色结束阶段主体询问",
    guard:"当前回合座仍存活，结束阶段未跳过。持有者能发动，弃牌有本回合 discard 事实且仍在弃牌堆。",
    cost:"可不归还，拒绝也消费本次机会。收牌者可不使用。", target:"当前回合座，可为自己。",
    read:"g.events g.discardPile t.number t.phase p.hand", write:"g.guo p.hand g.discardPile g.resolving",
    steps:[
      ["zones.emit msgs-17464.recordGuoDiscard guo-pilot.guoEnd","phaseBody","record check","只记本回合座实际 discard 事件对应的弃牌，按 ID 去重，排除一般结算、重铸和损毁。"],
      ["guo-pilot.resolveGuo msgs-17464.returnZhongchun","guo.return","chooseCard gain","写 endId。选择实体则弃牌堆移回当前角色手牌，记 use 凭据并发布 return。"],
      ["msgs-17464.zhongchunUses msgs-17464.useZhongchun","guo.use","option play expire","由接收者在临时 attacks=0 的合法菜单内选原实体、无转换无复合材料的 play。复核后不计次提交。放弃仅清凭据，保留手牌。"],
    ],
  },
  {
    id:"msgs-2973-classic/sk-4835", name:"忠勇", trigger:"本人出牌阶段单体杀提交、目标确认与响应跟踪，原材料收束前结算",
    guard:"精确拥有者，按轮次和待结算杀的栈顶凭据复核。处理区的杀、未离开过弃牌堆的响应闪才可回收。",
    cost:"可放弃并关闭该凭据。", target:"自己或非自己、非该杀已记录目标的存活者。",
    read:"g.resolving g.discardPile u.materials a.target g.revision", write:"g.loyalty p.hand g.resolving g.discardPile u.bonus",
    steps:[
      ["loyalty-window.openSlash loyalty-window.recordTarget loyalty-window.recordDefense movement.move","collectSlash","record expire","记录各校验目标、实际闪材料和虚拟闪。闪离弃牌堆则永久排除本次回收，嵌套杀后开先结。"],
      ["loyalty-window.receiptCards loyalty-window.resolveLoyalty zhongyong.zhongyong","loyalty loyalty.keep loyalty.take","chooseSeat gain give","无实体响应且无虚拟闪时可收杀。有可用闪时可收闪并可把杀交第三人。自己获得的实体加入本回合 ban，拒绝只弹出匹配凭据。"],
      ["zhongyong.zhongyong zhongyong.nextSlash rules.slashBudget","loyalty.pass","give quota damageValue","另一分支将闪交第三人，杀额度加 1 并置 boost。下一张杀 bonus 加 1 后清 boost，同一标志不重复累加。"],
      ["rules.playChoices rules.responses game.begin","-","suppress expire","ban 检查主动使用及借刀、无懈、救援响应材料，不笼统禁止所有打出。新回合移除 loyalty。"],
    ],
  },
  {
    id:"msgs-3670-classic/sk-3674", name:"明伐", trigger:"结束阶段展示，下一自身回合首次出牌阶段拼点",
    guard:"身份局已绑定羊祜，展示牌仍为本人所持，due 与 opened 符合当前回合和事件序号。", cost:"可不展示或放弃拼点。接受后展示牌和对方一张手牌同时作为拼点代价。",
    target:"一名有手牌且可拼点的其他存活角色。",
    read:"g.sequence p.hand p.equipment g.drawPile", write:"g.commandHero p.hand p.equipment g.discardPile g.drawPile g.rng",
    steps:[
      ["pilot-windows.pilotPhase msgs-3670.declare movement.move msgs-3670.ownerPhase","pilot.show","reveal record expire","展示手牌或装备。展示牌离开装备区或离手时清失效记录，手牌装备移入处理区例外。下个自身回合置 due，首次 play 锁序号。"],
      ["pilot-windows.pilotStep msgs-3670.compare","pilot.decline pilot.duel pilot.answer payment","private compare pay","无目标或放弃即清展示。双方揭牌，自己按 min(13, 原点数+2) 对对方 printed 点数，支付两张。严格大于才赢。"],
      ["msgs-3670.compare use.zoneOptions msgs-3670.reward pile-search.gainMatching","take pilot.reward","take search random gain","赢时可取对方一张手牌或装备，有候选先取。其后本人仍活且原点数>1，随机获得当前牌堆一张原点数减一的牌，无匹配不补。"],
      ["rules.legalActions msgs-3670.ownerPhase","-","suppress expire","平或负写 restricted，过滤本回合指向他人的 play 及四种全体牌。结束阶段清限制与到期展示，查询也比对回合号。"],
    ],
  },
  {
    id:"msgs-3670-classic/sk-3676", name:"戎备", trigger:"本人出牌阶段主动，限定一次",
    guard:"羊祜拥有该技能且未 spent。菜单要求目标装备数少于五，提交再查实际可用空槽。", cost:"选人可取消，确认即永久耗用，即使牌堆无匹配也消耗。",
    target:"任一存活且有可用空装备栏的角色，可选自己。",
    read:"p.spent p.equipment p.disabled g.drawPile t.number", write:"p.spent p.equipment g.drawPile g.rng g.stack",
    steps:[
      ["pilot-windows.canMuster pilot-windows.musterMenu msgs-3670.beginMuster","selectSkill pilot.muster","chooseSeat awaken slot","记录未禁用的空栏，按武器、防具、进攻坐骑、防御坐骑、宝物的次序排队。"],
      ["pilot-windows.pilotStep msgs-3670.arm pile-search.gainMatching use.commit","pilot.arm","search random gain equip continue","每次检查回合、终局和目标存活。已占槽或找不到牌就跳过。随机取当前牌堆匹配牌入手并由目标直接使用，保留未选牌序，不洗弃牌堆。下一 arm 插在该装备全部窗口之下。"],
    ],
  },
];
