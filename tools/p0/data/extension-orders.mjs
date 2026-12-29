export const orders = [
  {
    id:"msgs-13676-classic/sk-13702", name:"刚烈", trigger:"伤害后基础帧，每次正伤害一次",
    guard:"有效谋夏侯惇存活。自己或存活来源有手牌或装备才可选弃牌，来源存活才可选伤害。",
    cost:"可放弃，发动先选一条路线。", target:"弃牌可选自己或伤害来源，伤害仅打来源。",
    read:"p.life p.hand p.equipment g.rng", write:"g.stack p.hand p.equipment g.rng g.discardPile p.hp",
    steps:[
      ["skills.afterDamage xia-closing-pilot.xiaDamage xia-closing-pilot.choices","afterDamage xiaClosing.offerGanglie xiaClosing.ganglie","option check","入队和询问时各核对一次可行路线。无来源仍可选择自弃。"],
      ["xia-closing-pilot.xiaStep xia-closing-pilot.discardMenu","xiaClosing.ganglieDiscard discard xiaClosing.ganglieFollow damage","chooseCard random discard face damage","先弃时自选手牌或装备，来源的手牌盲弃，装备明弃。按被弃者视角判色，弃后若是黑色且来源存活，追加对来源 1 点普通伤害。"],
      ["xia-closing-pilot.xiaStep","damage xiaClosing.ganglieFollow xiaClosing.ganglieDiscard discard","damage count discard","先打时对来源造成 1 点普通伤害，待伤害全链结束再查双方手牌。相等且来源存活则再开一次弃牌，不再触发黑色追伤。"],
    ],
  },
  {
    id:"msgs-13676-classic/sk-13704", name:"清俭", trigger:"弃牌阶段强制弃牌的完整批次结束，直接截获选项回答",
    guard:"有效谋夏侯惇，本轮此持有者对该弃牌座未成功使用。批次初始欠弃恰好 1，唯一实体从该座手牌移入弃牌堆且仍在。",
    cost:"可拒绝，仅接受消耗本轮这对座位的资格。", target:"强制弃牌者和自己，可为同一人。",
    read:"t.round t.number g.revision g.transfers p.hand g.discardPile g.qingLedger", write:"g.qingBatch g.qingLedger g.discardPile p.hand g.drawPile g.prompt",
    steps:[
      ["game.resume qing-closing.qingStart discard-budget.closingWithLedger","resume","record count limit","按内部弃牌额度冻结起始手牌、应弃数、轮次、回合和可用主人。新轮滚动授权。"],
      ["game.transition qing-closing.qingDiscarded discard-budget.discardStep","-","check decide","每次真实 discard 动作验证手牌差集与移动。仅起始欠一且本次完成才开启返还询问，多张批次的最后一张不能单独触发。"],
      ["game.transition qing-closing.qingAnswer discard-budget.answerWithLedger discard-budget.answerReturn","resume","gain draw record expire","pick 的空步骤由 qingAnswer 专门处理。拒绝封闭本批。接受则先把原实体返还，再由技能主人摸 1，验证返还和摸牌凭据，消耗该对资格并重算最多 2 张新溢出。"],
    ],
  },
  {
    id:"msgs-4647-classic/sk-4644", name:"奸雄", trigger:"首回合准备阶段入口初始化，随后每次自己实际受伤后",
    guard:"谋曹操明置存活且技能有效。伤害结算生成唯一票据，按 revision 与体力变化索引归属，未消费方可领取。",
    cost:"初始必选 0、1、2 个治世。每张伤害票据可拒绝，接受后可再移去 1 个治世。", target:"自己和本次受伤仍在处理区的全部材料。",
    read:"g.revision g.changes d.card d.materials g.resolving p.mouMarks g.mouTickets", write:"p.mouMarks g.mouTickets g.mouCreated g.mouConsumed g.mouDamage g.resolving p.hand",
    steps:[
      ["game.enter h4b-mou-cao.mouCaoOpening h4b-mou-cao.mouCaoStep","phase mouCao.init","option mark","初始写入所选数，选择 0 时不发治世事件。"],
      ["damage.damage skills.afterDamage h4b-mou-cao.mouCaoAfter","afterDamage mouCao.recoverOffer","record check","按材料清单或单张 card 建票，询问时与处理区重新求交。失去资格记 dead，既无材料也无治世记 empty。"],
      ["h4b-mou-cao.mouCaoStep h4b-mou-cao.consume","mouCao.recoverDecline mouCao.recover","gain draw option","拒绝只消票。接受则校验并消票，先收全部剩余材料，再摸自选 1 至现有治世数的牌，零治世只收材料。"],
      ["h4b-mou-cao.mouCaoStep","mouCao.reduceOffer mouCao.reduce","decide mark","获得与摸牌后仍有治世可移除 1 个，拒绝不改标记。"],
    ],
  },
  {
    id:"msgs-4647-classic/sk-4645", name:"清正", trigger:"自己出牌阶段主体开始时，在 resume 之前",
    guard:"有其他存活者持手牌，自己手牌至少有 3−治世数 种花色。",
    cost:"初次可放弃，选定后弃尽所选 3−治世数 种花色的全部手牌。", target:"一名仍有手牌的其他存活者。",
    read:"p.mouMarks p.hand p.life t.phase", write:"p.hand g.discardPile g.stack p.hp p.mouMarks",
    steps:[
      ["game.phaseBody h4b-mou-cao.mouCaoPlay h4b-mou-cao.costs h4b-mou-cao.discardAll","mouCao.qingPay resume","option pay discard","列出完整花色子集，记录支付的实际实体清单，弃尽后重算目标。"],
      ["h4b-mou-cao.mouCaoStep h4b-mou-cao.otherHands","mouCao.qingTarget mouCao.qingLook mouCao.qingSuit","chooseSeat private discard","支付后才选其他人。仅给自己按花色展示其手牌，强制选其中一种全部弃置，若已无合法目标则止。"],
      ["h4b-mou-cao.mouCaoStep","damage mouCao.qingGainOffer mouCao.qingGain","count damage mark","目标实际弃置张数少于自己支付数则先造成 1 点普通伤害。随后仍有奸雄且治世少于 2 时可令治世加 1，与是否造成伤害无关。"],
    ],
  },
  {
    id:"msgs-4647-classic/sk-4646", name:"护驾", trigger:"谋曹操将承受伤害，未标 accepted 的 applyDamage",
    guard:"自己为主公且技能有效，本轮没有转移，存在其他存活魏势力角色。",
    cost:"可放弃，不消耗轮次。", target:"另一名存活魏势力角色，不要求其回答。",
    read:"p.role p.general p.mouGuardRound t.round d.target", write:"p.mouGuardRound g.stack d.target",
    steps:[
      ["effects.resolveEffect h4b-mou-cao.mouCaoBefore h4b-mou-cao.wei","applyDamage mouCao.guard","decide chooseSeat","列魏势力候选及放弃项，确认时重验主公、轮次、技能和原目标。"],
      ["h4b-mou-cao.mouCaoStep","applyDamage","redirect record continue","同意才记本轮，复制原伤害仅改目标，放弃用原目标。双方路径均以 accepted=true 续算，跳过受此旗标保护的前置询问。"],
    ],
  },
  {
    id:"msgs-12405-classic/sk-12406", name:"洛神", trigger:"自己准备阶段主体",
    guard:"谋甄姬有效，存活人数大于 1。", cost:"可不发动。选定后各被询问者必须自己展示一张手牌。",
    target:"任选存活起点，按循环座序排除自己，取前 ceil(存活数/2) 人。",
    read:"p.life p.hand t.phase t.seat", write:"p.hand p.zhenExempt g.discardPile g.stack",
    steps:[
      ["game.phaseBody h4b-zhen.zhenOffer h4b-zhen.zhenStep","zhen.choose zhen.next","chooseSeat continue","起点可选自己，名单冻结后逐座处理。死亡或无手牌直接跳过，不补人。"],
      ["h4b-zhen.zhenStep","zhen.show zhen.next","chooseCard reveal gain discard","重验手牌后公布。黑牌归谋甄姬并去重登记豁免，红牌直接弃置。下一座在当前移动反应后继续。"],
      ["h4b-zhen.zhenExempt rules.discardOptions movement.move game.begin","-","limit expire","登记牌不列为弃牌选项且增加内部额度。实体离手移除该项，下一回合开始清空。"],
    ],
  },
  {
    id:"msgs-12405-classic/sk-12407", name:"倾国", trigger:"响应候选转换及实际打出时",
    guard:"身份局谋甄姬有效，实体是自己的黑色手牌。",
    cost:"支付该一张手牌。", target:"要求闪的合法响应窗口。",
    read:"p.hand p.general g.scenario", write:"p.hand g.resolving g.events",
    steps:[
      ["rules.conversions h4b-zhen.zhenDodge rules.responses","-","convert respond","按实体原色加入闪候选，普通响应规则再过滤。不包括存牌和装备。"],
      ["responses.answer h4b-zhen.zhenRespond","resolveReply","pay announce","实答 as=闪且没有材料数组或数组仅含自身才发布本版技能，沿原响应继续。"],
    ],
  },
  {
    id:"msgs-2475-classic/sk-2476", name:"缮甲", trigger:"装备移出累计记录，自己出牌阶段主动一次",
    guard:"有效曹纯，本阶段尚未发动。", cost:"先摸 3，再强制弃 min(3−发动前累计装备损失, 当前手牌和装备数) 张。",
    target:"自己获得距离效果，额外杀可选攻击范围内可决斗的其他角色。",
    read:"p.chunLost p.hand p.equipment t.phase t.flags", write:"p.chunLost t.flags p.hand p.equipment g.discardPile g.stack",
    steps:[
      ["movement.move rules.activeSkills h4b-chun.startChun","selectSkill draw chun.pay","count mark draw","本版装备离区累计至多 3，跨回合保留。发动即记使用并冻结费用，先摸再付。"],
      ["h4b-chun.chunStep h4b-chun.freeTrick rules.targets","chun.pay","chooseCard discard range","逐张选满才弃。若不含锦囊及延时，标记本阶段锦囊和延时的距离豁免。不含基本牌则安排额外杀。零弃牌两项都满足。"],
      ["h4b-chun.chunStep rules.threatens","chun.offer chun.slash launch","decide chooseSeat slash","弃牌反应后重测攻击范围与空城。可选一人使用无材料普通杀，不扣主动次数。"],
    ],
  },
  {
    id:"msgs-2611-classic/sk-2649", name:"镇骨", trigger:"自己的结束阶段指定，自己当回合结束及目标以后首个回合结束各一次",
    guard:"有效郝昭，当前回合未登记，本阶段有其他存活者。失效或目标不再存活时到边界取消。",
    cost:"登记可放弃。到期后强制调整。", target:"一名其他存活者。",
    read:"t.number t.seat p.hand p.life p.haoOrders", write:"p.haoOrders g.haoReceipts p.hand g.discardPile",
    steps:[
      ["pilot-windows.pilotPhase h4b-hao.haoOffer h4b-hao.haoStep","hao.choose","chooseSeat record","记录目标、发令回合及 ownDone=false。"],
      ["game.begin h4b-hao.haoStep h4b-hao-binding.haoDelta","hao.close hao.settle","listen count draw expire","回合收尾逐单核对。首次改 ownDone，第二次或失效删除。每次用当前手牌重算，目标较少时补到 min(郝昭牌数,5) 且不倒扣，较多时弃至郝昭手牌数。记录差额、移动范围及过期状态。"],
      ["h4b-hao.haoStep","hao.pay","private chooseCard discard","需弃时由目标私选精确差额的手牌，校验去重和持有后逐张弃置。"],
    ],
  },
  {
    id:"msgs-14396-classic/sk-14402", name:"神速", trigger:"自己准备阶段入口",
    guard:"明置、正面朝上的有效谋夏侯渊，有 canDuel 的其他人。仅一名候选时只能选一组。",
    cost:"可不发动。选跳过判定与摸牌、摸牌与出牌、出牌与弃牌三组的非空子集，重叠时另翻面一次。", target:"每组选一名其他可决斗者，不可与上一组相同，不查距离。",
    read:"p.faceDown p.life p.hand t.phase g.xia", write:"g.xia t.skipped p.faceDown g.stack u.unanswerable",
    steps:[
      ["game.enter h4b-xia.xiaOffer h4b-xia-binding.xiaSkip h4b-xia-binding.xiaOverlap h4b-xia.xiaStep","xia.plan xia.next","option skip flip record","按位合并阶段并去重，掩码 3、6、7 时翻面。按选项编号递增执行。"],
      ["h4b-xia.eligible h4b-xia.xiaStep","xia.next xia.slash launch hit","chooseSeat slash continue suppress","每组重列普通、火、雷三类无材料杀与合法目标。第一类阶段组合可响应，第二、三类不可响应。每杀结算完再继续，失去技能或无候选则终止余组。"],
    ],
  },
  {
    id:"msgs-14396-classic/sk-14401", name:"整辎", trigger:"自己结束阶段主体",
    guard:"谋夏侯渊有效，本回合自己作为来源的实际伤害累计至少为当前体力。",
    cost:"可放弃，无材料。", target:"自己。",
    read:"p.hp p.linked p.faceDown t.seat t.xiaHarm d.source", write:"t.xiaHarm g.xiaHits p.hp p.linked p.faceDown",
    steps:[
      ["damage.damage h4b-xia.xiaRecover game.phaseBody","phaseBody","record count decide","按实际扣减量累计，限来源为当前回合的谋夏侯渊，无须伤害来自神速。"],
      ["h4b-xia.xiaStep damage.heal status.statusChange","xia.recover","heal flip link","再次核验阈值，先同步回复 1，再翻正并解除连环，只为原先背面或横置的状态各发相应事件。"],
    ],
  },
];
