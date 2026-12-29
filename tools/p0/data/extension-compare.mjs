export const compare = [
  {
    id:"msgs-3664-classic/sk-3667", name:"借兵", trigger:"杨阜实际受伤，基础 afterDamage 末尾",
    guard:"专属身份场景，技能有效，正伤害记录、序号、来源与实际事件一致，未关闭该序号，存在有牌的第三方。",
    cost:"可放弃，每次伤害至多取一张。", target:"除自己和伤害来源外的任一存活者，无来源时仅排除自己。",
    read:"g.yangDamage g.events g.yangBorrowClosed p.hand p.equipment p.disabled t.lockedHand", write:"g.yangDamage g.yangBorrowClosed g.yangReceipt g.yangEquipment p.hand p.equipment g.rng",
    steps:[
      ["damage.damage skills.afterDamage h2-yang-borrow.offerYangBorrow h2-yang-borrow.donors","afterDamage","record check chooseSeat","按真实体力扣减建立票据，只展示有可取牌的候选座位。回答先封闭该次机会，拒绝写空收据。"],
      ["h2-yang-borrow.pool h2-yang-borrow.yangBorrow","yangBorrow","random take reveal record","把可取手牌和装备合入同一个随机池，取一张入手并展示，记录实体及随机状态前后值。"],
      ["h2-yang-borrow.yangBorrow movement.move","launch","equip play expire","若是装备且栏位、替换、手牌锁和使用权限允许，强制安排自己使用，实体离开处理区清装备凭据。"],
    ],
  },
  {
    id:"msgs-3664-classic/sk-3668", name:"扞难", trigger:"自己出牌阶段主动，阶段一次",
    guard:"专属身份场景，杨阜有效、无待拼点且有手牌，阶段未跳过。",
    cost:"选人前可取消，确认后双方各支付一张手牌。", target:"另一名有手牌、无谦节的存活者。",
    read:"t.flags t.phase g.revision p.hand g.privateCompare", write:"t.flags g.privateCompare g.compareOutcome p.hand g.discardPile p.hp",
    steps:[
      ["rules.activeSkills h2-yang-compare.activateHannan h2-yang-compare.compareStep private-compare.beginCompare","selectSkill privateCompare.target","chooseSeat mark","确定目标才写技能键与待办，绑定双方和回合。"],
      ["private-compare.compareMenu private-compare.seal private-compare.outcomeOf","privateCompare.owner privateCompare.peer","private compare reveal discard","自己先选只密封，不移牌。对方选定后才按各自 printed 取点，双方实体入处理区、依次公开再结算。"],
      ["h2-yang-compare.compareStep","damage","record damage expire","清待办并写结果。胜者对败者造成 1 点普通伤害，杨阜也可能是受伤方。平点不造成伤害。"],
    ],
  },
  {
    id:"msgs-12848-classic/sk-12853", name:"势吓", trigger:"自己出牌阶段主动拼点，随后伤害和回合边界检查",
    guard:"专属身份场景，牵招技能有效，阶段未跳过，自己有手牌且无待拼点或使用键。",
    cost:"选人前可放弃。双方各拼一张手牌，未胜时自己可能再弃一张。", target:"另一名有手牌、无谦节的存活者。",
    read:"t.flags t.number p.hand p.equipment g.qianCompare g.qianWards d.source d.target", write:"t.flags g.qianCompare g.qianOutcome g.qianDiscard g.qianWards g.qianPrevented g.qianExpired p.hand p.equipment g.rng",
    steps:[
      ["h2-qian.canShixia h2-qian.activateShixia h2-qian.qianStep private-compare.beginCompare","selectSkill qianCompare.target","chooseSeat mark","确认目标后写阶段使用标记，建立牵招专用待办。"],
      ["private-compare.seal private-compare.outcomeOf h2-qian.qianStep","qianCompare.owner qianCompare.peer","private compare reveal discard","先自己后对方密选。第二次提交后才移牌、公开、结算，按双方视角点数写胜负。"],
      ["h2-qian.qianStep","discard","random discard record","平点或失败时从自己剩余可弃手牌及装备中随机弃一张，记录随机凭据。没有候选则免。获胜则替换同一主人和来源的防护记录。"],
      ["damage.damage h2-qian.qianPrevent game.advance h2-qian.qianClose","applyDamage next","prevent expire","获胜后该来源对牵招的正伤害在扣护甲前全数防止，记录每次防止量，不消耗防护。轮到来源在后续回合走 next 时移除。"],
    ],
  },
  {
    id:"msgs-12848-classic/sk-12854", name:"镇抚", trigger:"自己回合记录失牌，未跳过的结束阶段主体一次",
    guard:"有效牵招。本人本回合有 discard 或非获得 take 的具体实体及手牌、装备或判定区到弃牌堆的匹配移动。",
    cost:"可放弃，询问和处理均按回合去重。", target:"一名其他存活者。",
    read:"g.events g.transfers g.qianLoss t.number t.skipped p.life", write:"g.qianLoss g.qianAskedTurn g.qianDoneTurn g.qianShieldReceipt p.shield",
    steps:[
      ["zones.emit h2-qian.qianLossEvent","-","listen record","仅计本人的对应区域到弃牌堆，按 revision 与移动索引去重。单有失牌而无对应事件或实体不算。"],
      ["game.phaseBody h2-qian.offerQianShield h2-qian.qianShield status.statusChange","qianShield","chooseSeat armor record","有目标才记已询问。回答后核对回合与候选，记完成及收据。放弃写空目标，否则给目标 1 护甲并发布技能和护甲事件。"],
    ],
  },
  {
    id:"msgs-1556-classic/sk-4778", name:"马术", trigger:"界马岱专属身份场景发牌及距离查询",
    guard:"无额外规则包，精确身份版本，角色存活明置、未 muted、未扣留马术且原始绑定包含此键。",
    cost:"无。", target:"自己到其他角色的有向距离。",
    read:"g.scenario p.general p.life p.withheld p.concealed", write:"g.events",
    steps:[
      ["identity.deal h2-jie-dai.jieDaiOpening","-","announce","开局对实际有此绑定的精确座位播报 ride。"],
      ["rules.distances h2-jie-dai.jieDaiDistance msgs-1556.daiDistance","-","distance","由原生距离函数执行 max(1,d−1)。潜袭传 native=true，不在辅助函数里再扣一次。"],
    ],
  },
  {
    id:"msgs-1556-classic/sk-4780", name:"潜袭", trigger:"自己的准备阶段主体，每回合一次机会",
    guard:"有效界马岱，未跳过准备，无待办，非受压制状态，当前回合尚未询问。",
    cost:"可拒绝。发动先摸 1，之后有可弃手牌或装备就必须弃 1。", target:"支付后距离恰为 1 的其他存活者。",
    read:"p.hand p.equipment t.phase t.skipped g.revision g.jieDai", write:"g.jieDai g.jieDaiPaid p.hand p.equipment g.discardPile",
    steps:[
      ["game.phaseBody h2-jie-dai.offerJieDai h2-jie-dai.jieDaiStep msgs-1556.openQianxi","jieDai.offer","decide draw record","建立当回合状态。拒绝也记录机会。接受才摸牌，无可付牌则结束。"],
      ["msgs-1556.qianxiCosts msgs-1556.payQianxi msgs-1556.qianxiTargets msgs-1556.chooseQianxi","jieDai.pay jieDai.target","chooseCard discard face distance chooseSeat","按自己 printed 先记所弃颜色，弃后重算距离。无目标则空结，否则锁定一个目标和颜色并清待办。"],
      ["rules.legalActions h2-jie-dai.jieDaiAllowed msgs-1556.qianxiAllowed h2-jie-dai.resetJieDai","-","suppress respond expire","本回合在最终动作列表过滤目标的 play 和 respond。仅非空且所有材料按目标视角均为禁色时阻止，混色及无材料通过。下回合开始清除。"],
    ],
  },
  {
    id:"msgs-2224-classic/sk-2227", name:"骁果", trigger:"其他角色的结束阶段入口",
    guard:"精确乐进场景，双方存活，乐进技能可用且有基本手牌，无未完成票据。",
    cost:"乐进可弃一张基本手牌或放弃。目标可再弃一张装备牌抵消。", target:"当前回合座。",
    read:"p.hand p.equipment p.life t.number t.phase g.yuePending", write:"g.yuePending g.yueApplying g.yueReceipt p.hand p.equipment g.discardPile p.hp",
    steps:[
      ["game.enter h3-yue.queueYuePilot msgs-2224.queueYue traits.resolveTrait h3-yue.offerYuePilot","trait.骁果 yue.pay","listen decide chooseCard","经 trait 的精确版本分流，把可选基本牌与放弃改写成 yue 支付步骤。"],
      ["h3-yue.resolveYue h3-yue.settleAnswer msgs-2224.answerYue","discard yue.answer yue.settle","pay option continue","登记双方及支付，先弃基本牌，之后问目标是否弃手中装备牌或已装备实体。无装备直接转入伤害分支。"],
      ["h3-yue.resolveYue","discard yue.draw","discard draw record","目标弃装备后，等费用反应完成才同步让乐进摸 1，记录移动范围和实际摸到数，清票据。"],
      ["h3-yue.resolveYue h3-yue.yueDamageStart h3-yue.yueDamageEnd","damage applyDamage","damage record expire","目标拒弃或无装备时，乐进对其造成 1 点普通伤害，复核实际扣减索引及数值后结票。"],
    ],
  },
  {
    id:"msgs-3120-classic/sk-3121", name:"征荣", trigger:"自己出牌阶段使用的牌含至少一个其他目标，目标结算后累计",
    guard:"有效毌丘俭。每次符合条件的用牌计一次，计数成为偶数且有其他角色有可取牌时收荣。",
    cost:"有候选时必须选一人。", target:"任一有手牌或装备的存活他人，无须是刚才的目标。",
    read:"t.phase u.actor p.h4honor p.hand p.equipment p.life", write:"p.h4honor p.hand p.equipment p.fields g.rng",
    steps:[
      ["use.commit guan.guanAfterUse guan-binding.tallyHonor guan.guanStep","guan.honorCount","count target record","冻结初始目标列表，在调度各目标前先压下计数任务。多目标只计一，累计值保存在玩家上，跨回合继续。"],
      ["guan-binding.honorTargets guan-binding.honorCard deposits.deposit","guan.honor","chooseSeat random pile reveal","每逢偶数选择供牌者，在其手牌和装备合集中随机取一，经处理区公开附为荣。无候选不补发。"],
    ],
  },
  {
    id:"msgs-3120-classic/sk-3122", name:"鸿举", trigger:"自己准备阶段入口",
    guard:"身份局毌丘俭存活且已明置，技能有效，尚未觉醒。场上至少一人已死，荣至少三张且实体互异。",
    cost:"强制觉醒，换牌可选。即使不换也要减 1 点体力上限。", target:"自己。",
    read:"g.scenario p.general p.concealed p.life p.fields p.hand p.spent t.seat t.phase", write:"p.hand p.fields p.spent p.maxHp p.hp",
    steps:[
      ["game.enter guan.guanPhase guan.win kuai-binding.owns guan-binding.awaken guan.guanStep guan.pub","guan.awake draw","awaken count draw","入栈与执行时都核验觉醒条件。重验成功才公布鸿举，按此时荣的总数摸牌，摸完再开等量交换。"],
      ["guan-binding.exchangeHonor deposits.swapDeposits guan.guanStep filters.spendOnce loadout.learned damage.lose","guan.exchange loseMaxHp","exchange chooseCard grant loseMaxHp","从摸牌后的手牌开始，交替选择一张手牌和一张荣。等量时可完成，允许零交换。确认时重验整组等量、实体互异及当前位置，通过后先存入所有选定的手牌，再取回所选荣。写入鸿举消耗键授予本版清侧 sk-3123，随后结算减上限。"],
    ],
  },
  {
    id:"msgs-3120-classic/sk-3123", name:"清侧", trigger:"鸿举后自己的出牌阶段主动，有荣可重复",
    guard:"已消耗鸿举并拥有本版清侧。荣和所弃实体不同，目标存活，选择至执行期间仍合法。",
    cost:"弃一张荣，可在确认前放弃。", target:"任意存活者的指定装备或判定牌，包括自己。",
    read:"p.spent p.fields p.equipment p.delays g.revision", write:"p.fields g.resolving g.discardPile p.equipment p.delays",
    steps:[
      ["rules.activeSkills guan.canQingce guan.clearOptions guan-binding.clearHonor guan.qingceMenu","selectSkill","check chooseSeat chooseCard","枚举每张荣与合法公开实体的组合，菜单同时锁定供费牌、目标和要弃的牌。"],
      ["guan.guanStep deposits.releaseCard effects.resolveEffect","guan.clear take","pay discard pile","重验完整组合，以 sk-3122 为来源公布技能，先把荣经处理区弃掉，再用 obtain=false 的 take 弃指定实体。"],
    ],
  },
];
