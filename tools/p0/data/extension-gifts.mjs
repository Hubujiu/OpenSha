export const gifts = [
  {
    id:"msgs-2828-classic/sk-2829", name:"秉清", trigger:"本人出牌阶段提交使用时记花色，整张牌结算返回时询问",
    guard:"明置、存活、未被压制，非判定使用。恰好一个实体材料，取持有人 printed 花色。新阶段重置，重复花色不入栈。",
    cost:"可放弃。弃牌分支弃目标的一张，首种花色没有收益。", target:"两种花色时任一存活者。三种时有合法区域牌者。四种时其他存活者。",
    read:"u.actor u.judging u.materials t.phase p.hand p.equipment p.delays g.revision", write:"g.mao p.hand p.equipment p.delays g.discardPile p.hp",
    steps:[
      ["use.commit msgs-2828.markMao msgs-2828.recordBingqing","bingqing","face record continue","为新花色登记递增 useId 和 pending 栈。普通打出不计。回到该 ID 时使用当前已记录花色数，包括嵌套使用。"],
      ["msgs-2828.offerMao msgs-2828.bingqingChoices","bingqing","chooseSeat chooseCard private","只给本人菜单。三色可指定自己的手牌、装备、判定牌，其他人的手牌仅能盲选，按 canTake 过滤。"],
      ["msgs-2828.finishBingqing","bingqing take damage","expire draw take discard damage","按 revision、回合和栈顶复核并弹出一次。空选不生效。二色同步摸 2。三色自己手牌直接弃，其余同步调用 take。四色由本人造成 1 点普通不传导伤害。"],
    ],
  },
  {
    id:"msgs-2762-classic/sk-2772", name:"资援", trigger:"本人出牌阶段主动",
    guard:"有其他存活者，未用，手牌与装备中存在可赠送且实体点数和为 13 的非空子集。",
    cost:"所选牌全部交给目标，选牌与选人均可放弃。", target:"另一名存活者，可满体力。",
    read:"p.hand p.equipment g.scenario g.rules t.flags", write:"t.flags p.hand p.equipment p.hp g.transfers",
    steps:[
      ["rules.activeSkills mi-gift.canAid mi-gift.possible mi-gift.aidMenu","selectSkill","chooseCard pay","用原始牌面 rank 做可达和检查。只显示仍能恰好凑足 13 的下一张，拒绝重复、越界或已不属于自己的牌。"],
      ["mi-gift.aidMenu movement.receive damage.heal","selectSkill","chooseSeat mark give heal","和为 13 后选择并复核接收者。写技能键、发布 base，依次交付，最后同步回 1，满体力仍可收牌。"],
    ],
  },
  {
    id:"msgs-2762-classic/sk-2773", name:"巨贾", trigger:"身份局初次进入 begin，常规发牌已结束且回合号仍为 0。另在计算手牌上限时生效。",
    guard:"初始摸牌要求精确版糜竺且 has 巨贾。非训练桌手牌上限直接按版本判定。", cost:"强制，无支付。", target:"本人。",
    read:"t.number p.general p.hp p.maxHp g.scenario g.rules", write:"p.hand g.drawPile g.events",
    steps:[
      ["game.begin mi-gift.miDeal zones.draw","start","check announce draw","发布巨贾 base，直接额外摸当前 maxHp 张，计入主公上限加成。后续回合不重复，也不经过阶段摸牌数查询。"],
      ["rules.turnLimit rules.discardOptions kernel.allowance kernel.checkFrame","-","limit","运行时在非训练桌的 handLimit(p) 上加当前 maxHp。内核校验行动座的决策边界时按 max(0, hp) 加投影中的 cap 复算。两者均在 @handLimit 修正之前按版本加成，无额外事件。"],
    ],
  },
  {
    id:"msgs-3986-classic/sk-3987", name:"抚蛮", trigger:"出牌阶段赠杀，随后按实体离手与用牌事件结算",
    guard:"身份局本人存活明置，有可赠的单体杀手牌。每回合每名接收者一次。",
    cost:"一张手牌中的普通或属性杀。两步均可取消。", target:"其他存活且本回合未收过本技能牌者。",
    read:"p.hand t.flags t.number g.sequence g.transfers g.events", write:"p.hand t.flags g.h109c g.drawPile",
    steps:[
      ["rules.activeSkills ma-gift.canGive ma-gift.giftMenu","selectSkill","chooseCard chooseSeat mark give","复核牌与目标后记抚蛮/座号，交付并按实体 ID 覆盖旧凭据，保存接收者、回合与事件序号。"],
      ["use.commit game.advance ma-gift.fumanUse","-","record check draw","检查接收者手牌区第一次离区。仅移入处理区、之后有接收者同 ID 无 as 的 play 且赠者仍可发动时，赠者同步摸 1。单纯打出、弃置、转赠只消耗记录。"],
      ["game.advance ma-gift.fumanEnd","next","expire","还在手中者保留到接收者后续回合收尾的 next 检查，以接收者和赠牌回合过滤过期记录。"],
    ],
  },
  {
    id:"msgs-2048-classic/sk-3570", name:"天妒", trigger:"自己最终判定牌生效后，戏志才分支之后、初始天妒之前",
    guard:"界郭嘉持有该精确技能，牌仍在处理区且尚无同牌 gain 待执行。",
    cost:"可放弃。", target:"自己获得该张最终判定牌。",
    read:"p.general p.life g.resolving g.stack", write:"g.resolving p.hand g.events",
    steps:[
      ["judge.judgeResult h4-pilot.h4Judge h4-c26.tianduChoice","judgeResult","judge decide check","按判定拥有者和处理区实牌开窗，避免和既有自动取牌重复。"],
      ["h4-pilot.h4Step effects.resolveEffect","h4.envy gain","announce gain","确认后再核对拥有权和实体，过期拒绝。发布 base 事件再入栈 gain，放弃留给原判定收束。"],
    ],
  },
  {
    id:"msgs-2048-classic/sk-3572", name:"遗计", trigger:"受伤后，按实际伤害点数开窗",
    guard:"明置存活的界郭嘉，实际点数为 1 到 255 的整数。", cost:"每点独立可拒绝摸牌，摸后可保留。", target:"自己摸牌，可分给其他存活者，接收者可重复。",
    read:"p.life p.hand g.rules g.revision", write:"p.hand g.drawPile g.prompt g.transfers",
    steps:[
      ["skills.afterDamage h4-pilot.h4Damage h4-c26.damageWindows h4-pilot.h4Step","afterDamage h4.yiji","decide continue","先压入剩余点数的 yiji，再询问本点。因此放弃本点仍继续下一点。"],
      ["h4-pilot.h4Step","h4.giftMenu draw","announce draw","given=−1 表示确认，发布 draw，先摸 2 再以 given=0 打开赠牌菜单。"],
      ["h4-pilot.giveMenu h4-c26.yijiGifts h4-pilot.h4Step","h4.gift gift h4.giftMenu","chooseCard chooseSeat give","从当前全部可赠手牌中逐张选择，重新校验牌和座位。先交付再重开，累计两张、无候选或选择保留时结束本点。"],
    ],
  },
  {
    id:"msgs-1065-classic/sk-4656", name:"强袭", trigger:"本人出牌阶段主动",
    guard:"每个其他存活目标限一次。按每种代价重新计算支付后的攻击范围，不设两次总上限。",
    cost:"流失 1 点体力，或弃一张手牌区或装备区的武器。可取消。", target:"支付后仍在本人攻击范围内的其他角色。",
    read:"p.hand p.equipment t.flags p.life", write:"t.flags p.hp p.equipment p.hand g.discardPile",
    steps:[
      ["h4-pilot.assault h4-c26.assaultChoices rules.threatens h4-pilot.h4Menu","selectSkill","range chooseCard chooseSeat","按代价与目标组成候选，剔除已有 技能键-座号 标记者。"],
      ["h4-pilot.h4Step","h4.assault loseHp discard damage","check mark loseHp discard damage","复核整对选择，发布 hp 或 weapon、标记目标。伤害先入栈，支付先执行。返回后由自己造成 1 点普通不传导伤害。"],
    ],
  },
  {
    id:"msgs-2153-classic/sk-4658", name:"驱虎", trigger:"本人出牌阶段主动，限一次",
    guard:"本人和对方均有手牌，对方体力严格更高，存活且无谦节。",
    cost:"选目标可取消，开始后双方各密选一张手牌拼点并弃置。", target:"对方。若赢再选其攻击范围内除其本人外的存活角色，可能包括自己。",
    read:"p.hp p.hand p.equipment t.flags g.rules", write:"t.flags p.hand g.discardPile p.hp g.events",
    steps:[
      ["h4-pilot.tiger h4-c26.tigerTargets h4-pilot.h4Menu h4-pilot.h4Step","selectSkill h4.duel","chooseSeat private chooseCard","先选角色，自己先选，对方后选。两张牌齐备前不扣牌、不记使用，提交时复核持有关系。"],
      ["h4-pilot.h4Step h4-c26.comparison payment.payment","h4.duel payment","compare reveal pay discard mark","记次并按各自 printed 点数严格大于判赢，平局同负。发布 win 或 not-win，依次展示并同步支付双方的牌。"],
      ["h4-pilot.victims h4-pilot.h4Step","h4.victim damage","range chooseSeat damage","赢时等支付后再检查对方存活和范围，无候选结束，有则自己必选并复核。未赢时自己为受害者。两路均以对方为来源造成 1 点普通不传导伤害。"],
    ],
  },
  {
    id:"msgs-2153-classic/sk-4660", name:"节命", trigger:"实际受伤后，每一点一次",
    guard:"身份局明置存活，按 1 至 255 的实际伤害点数初始化。", cost:"每点可单独放弃。", target:"任一存活角色，包括自己。",
    read:"p.life p.hand p.maxHp", write:"g.drawPile p.hand g.stack",
    steps:[
      ["skills.afterDamage h4-pilot.h4Damage h4-pilot.h4Step","afterDamage h4.jieming","continue chooseSeat","先安排余下点数再询问，拒绝只跳本点。"],
      ["h4-pilot.h4Step h4-c26.jiemingTargets","h4.jiemingDraw draw","check draw","复核接收者并发布 draw，先让目标摸 2。"],
      ["h4-pilot.h4Step h4-c26.jiemingBonus","h4.jiemingBonus draw","check draw","等前一步及其子窗口完成后，目标仍存活且当前手牌数小于其体力上限时发布 bonus，自己另摸 1。"],
    ],
  },
  {
    id:"msgs-3101-classic/sk-3102", name:"荐降", trigger:"其他角色使用牌对自己执行 beginTarget",
    guard:"拥有者明置存活，u.actor 非自己且此目标续体尚未 advised。",
    cost:"可放弃。", target:"此刻存活角色中手牌最少者，所有并列者均可选，包括自己。",
    read:"u.actor u.target u.advised p.hand p.life", write:"u.advised p.hand g.drawPile",
    steps:[
      ["use.beginTarget kuai.h4b2Target kuai-binding.recommendTargets","target","check chooseSeat","支付后的手牌数决定候选。先压回 advised=true 的原目标任务，再开选择。放弃也不重复询问。"],
      ["kuai.h4b2Step","h4b2.recommend draw target","announce draw continue","确认后复查拥有权，发布 base，目标摸 1，再继续原目标处理。"],
    ],
  },
  {
    id:"msgs-3101-classic/sk-3103", name:"审时", trigger:"阳为自己出牌阶段主动，阴为受到其他角色实际伤害后，回合收尾复查赠牌",
    guard:"初始阳。阳未写本回合技能键，阴要求非空且存活的其他来源。两面均须有可赠的手牌或装备。",
    cost:"赠一张可通过 canGift 的自有牌。阳可取消，阴先征求查看同意，查看后必须选牌。",
    target:"阳取全场存活者中手牌最多的其他人，自己独占最多时无目标。阴只能给伤害来源。",
    read:"p.yin p.hand p.equipment t.flags d.source d.counsel", write:"p.yin t.flags p.h4gift p.hand p.equipment p.hp",
    steps:[
      ["kuai.h4b2Active kuai-binding.counselTargets kuai.h4b2Menu kuai.h4b2Step","selectSkill h4b2.yang gift damage","chooseCard chooseSeat mark give damage","阳复查后转阴并记次，先送牌，再对目标造成带 counsel 的 1 点普通伤害。"],
      ["damage.damage kuai.h4b2Step","h4b2.reward h4b2.rewardDraw draw","death chooseSeat draw","该伤害使体力≤0 时预排奖励，结算时确已阵亡才可选一名手牌不足 4 的存活者，重算差额补至 4。"],
      ["skills.afterDamage kuai.h4b2Damage kuai.h4b2Step","h4b2.offerYin h4b2.inspectYin h4b2.yin gift","decide private give record","阴同意后只给拥有者显示来源手牌，选择己牌后转阳，记 receiver、card、turn、lost=false 并赠出。"],
      ["kuai.h4b2Move kuai.h4b2Start kuai.h4b2Step","h4b2.close h4b2.retain draw","record expire draw","离开接收者所属区或处理区到两者以外时标 lost。收尾取出并清空当回合记录，仅未丢失、接收者仍活且牌在其手牌或装备时，拥有者手牌不足 4 则补至 4。"],
    ],
  },
];
