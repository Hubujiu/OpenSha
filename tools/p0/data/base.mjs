// Runtime skill keys here are the unqualified Chinese strings from roster.
// "id" is the independent directed-test ID from tools/skill-audit.mjs.
export const base = [
  {
    id:"jianxiong", name:"奸雄", trigger:"实际受伤后，伤害后续体的奸雄分支",
    guard:"入队时有技能，轮到时自己仍为 alive。取 materials，未提供时才回退到单张 card，且只留仍在处理区的实体。",
    cost:"无。选择全收或放弃。", target:"自己。每次伤害一问，不按点数重复。",
    read:"p.life d.materials d.card g.resolving", write:"g.resolving p.hand",
    steps:[
      ["damage.damage skills.afterDamage","afterDamage afterDamage.奸雄","check decide","濒死链先走完。若同时拥有多个基础受伤技能，按奸雄、遗计、反馈、刚烈出栈。无剩余材料时不询问，来源为空不阻止收牌。"],
      ["skills.afterDamage effects.resolveEffect","logSkill gain","announce gain","同意后先记录技能，再按材料顺序逐张从处理区入手。每次 gain 复查牌仍在及接收者未死，原结算不再弃置已取走的牌。"],
    ],
  },
  {
    id:"hujia", name:"护驾", trigger:"需要闪的 evade，含自己的八卦阵判定之前",
    guard:"主公或实验桌主将可见且有护驾，本次请求未 called，有其他明置魏势力非死亡座位。",
    cost:"主公可不求助。首个成功者实际支付一份闪的材料，或由其八卦阵判红替代。", target:"从当前回合座起按递增座次逐一请求其他魏将。",
    read:"p.role p.general p.concealed p.equipment t.seat a.helpOffered a.needed", write:"g.prompt g.stack p.hand g.resolving g.discardPile",
    steps:[
      ["rules.assistants weapons.defend rules.legalActions game.transition","attack evade logSkill request","respond option","自己有可用八卦阵时先选求助或自己响应，重入的 attack 标记 helpOffered。普通闪窗口可直接 activate 求助。"],
      ["responses.requestHelp responses.assist judge.judgeResult","assist judgeStart judgeResult","judge respond","协助者可先用八卦阵。红判成功，黑判、无判定牌或放弃判定以 checked 继续问实体闪。"],
      ["responses.answer responses.resolveReply responses.helped responses.defended","resolveReply request helped attack miss","pay continue","失败继续下一席。耗尽后有 helpOffered 则回到已标记的 attack，否则将原响应标为 called 再问本人。成功扣一份闪需求，仍不足则清除 helpOffered 再开防御，否则进入 miss。"],
    ],
  },
  {
    id:"fankui", name:"反馈", trigger:"实际受伤后的反馈分支",
    guard:"自己存活，来源存在且未死。zoneOptions 按 @canGain 枚举，不含判定区。",
    cost:"可放弃，单次伤害最多取一张。", target:"伤害来源的随机手牌或指定装备。来源为自己时排除手牌。",
    read:"d.source p.life p.hand p.equipment g.rules g.rng", write:"p.hand p.equipment g.rng g.transfers",
    steps:[
      ["skills.afterDamage use.zoneOptions","afterDamage.反馈","chooseCard take","无合法区域直接返回。菜单不展示来源手牌 ID，选择装备则带实体 ID。"],
      ["effects.resolveEffect zones.detach movement.receive","take","random gain","执行时复查区域。手牌以随机索引取一张，装备明取。牌入自己手牌，盲取事件的 card 仍为 null。这一路仅记录 take，没有独立技能播报。"],
    ],
  },
  {
    id:"guicai", name:"鬼才", trigger:"判定牌生效前时机之后，逐座改判",
    guard:"从当前回合座起轮到自己，有可用手牌。实验桌先处理极略，鬼才优先于鬼道，retrialCards 另查手牌封锁和响应权限。",
    cost:"一张手牌作新判定牌，或不改判。", target:"当前判定，不限制被判定人。",
    read:"t.seat p.hand g.resolving g.fate g.chenDing", write:"p.hand g.resolving g.discardPile g.fate g.chenDing",
    steps:[
      ["judge.startJudge judge.replaceJudge filters.retrialCards","judgeStart replaceJudge","chooseCard retrial","当前座位只询问一次。无牌或放弃将旧 revealed 原样传给余下座位。"],
      ["judge.swapJudge judge.replaceJudge","swapJudge replaceJudge judgeResult","reserve discard retrial","脱离所选手牌，旧牌从处理区弃置，新牌进入处理区。同步定品及武魂引用，发布鬼才。余下座位可再改判，仅最终牌生效。"],
    ],
  },
  {
    id:"ganglie", name:"刚烈", trigger:"实际受伤后的刚烈分支",
    guard:"自己存活，来源非空且未死亡。按次触发。", cost:"可不判定。非红桃时来源可弃两张手牌抵消伤害。", target:"判定者为自己，反击对象为原伤害来源。",
    read:"d.source p.life p.hand g.drawPile", write:"g.resolving g.discardPile p.hand p.hp",
    steps:[
      ["skills.afterDamage judge.startJudge","afterDamage.刚烈 logSkill judgeStart","decide announce judge","选择判定才记录刚烈。无判定牌或放弃则结束。"],
      ["judge.judgeResult skills.retaliate","judgeResult settle retaliate","check option","最终牌按判定者牌面读取。红桃结束，其他花色在收束判定牌后复查来源未死并枚举手牌两两组合。"],
      ["skills.retaliate payment.payment","payment damage","pay discard damage","选择组合则整组弃置。没有组合或选择受伤时，由自己对来源造成 1 点普通、不传导的伤害。"],
    ],
  },
  {
    id:"tuxi", name:"突袭", trigger:"未跳过的摸牌阶段主体，实验桌特殊摸牌替代之后",
    guard:"有突袭，按座次枚举其他有手牌且未死者。与裸衣并存时先选替代技能或正常摸牌。",
    cost:"替换整次正常摸牌。", target:"一名或两名不同的其他角色，双目标按座次组合。",
    read:"p.hand p.life t.seat g.rng g.rules", write:"p.hand g.rng g.drawPile",
    steps:[
      ["game.phaseBody skills.skill core.drawCount","phaseBody skill draw","drawCount option","无目标自动摸正常数量，有目标也可选择正常摸牌。使用经修改器计算的数量。"],
      ["skills.skill effects.resolveEffect","logSkill take","announce chooseSeat take random","确认后逐人执行 card=null 的 take，直接检查目标未死且有手牌，不走 zoneOptions 的 @canGain 过滤。每人随机获得一张，落空不补摸。"],
    ],
  },
  {
    id:"luoyi", name:"裸衣", trigger:"摸牌阶段替代，之后检查本回合杀及决斗",
    guard:"有裸衣且进入正常摸牌主体，选择该替代。", cost:"摸牌数变为 max(0, drawCount−1)，可放弃正常摸牌数的改动。", target:"自己的阶段摸牌及自己在当前回合造成的指定伤害。",
    read:"g.rules t.seat t.flags u.actor d.source", write:"t.flags p.hand a.damage d.damage",
    steps:[
      ["game.phaseBody skills.skill core.drawCount","skill logSkill flag draw","option mark drawCount draw","同意时先记录技能、写裸衣标记，再按减少后的数量摸牌。正常分支不写标记。"],
      ["use.applyCard responses.resolveReply game.begin","apply attack duel damage","damageValue expire","单体杀构造 attack 时若使用者为当前回合座则加 1。非南蛮决斗无人应答时若当下伤害来源为回合座也加 1。随新回合 flags 重建消失。"],
    ],
  },
  {
    id:"tiandu", name:"天妒", trigger:"自己的最终判定牌生效后",
    guard:"判定有实体结果，先尝试戏志才及界郭嘉的独立分支，再检查本技能。",
    cost:"无，可放弃。", target:"自己判定的最终 revealed。",
    read:"g.resolving p.life", write:"g.resolving p.hand",
    steps:[
      ["judge.judgeResult","judgeResult","judge decide","先压入后继、settle 和适用的取牌任务并投递判定牌生效后，再设私有选择。放弃不改变既有续体。"],
      ["effects.resolveEffect zones.settle","gain settle","gain","选择获得时先于已排入的判定后续体运行 gain，无独立技能播报。只取仍在处理区的牌，角色已死或牌已移走则无效果。随后同一实体不能再获得或弃置。"],
    ],
  },
  {
    id:"yiji", name:"遗计", trigger:"实际受伤后的遗计分支，每点一次",
    guard:"自己存活，以实际伤害 amount 初始化 left。", cost:"无。每轮可拒绝开始分配，拒绝即终止本次余下点数。", target:"按牌堆顺序逐张指定任一未死座位，包括自己，可重复。",
    read:"p.life g.drawPile g.discardPile", write:"g.drawPile g.resolving p.hand g.prompt",
    steps:[
      ["skills.afterDamage skills.bequeath","afterDamage.遗计 bequeath logSkill","decide continue","left≤0 或已死即止。接受才写日志并以空 ids 进入取牌分支。"],
      ["skills.bequeath zones.takeTop movement.processCard","bequeath","reserve private","依次取顶至多两张进入处理区。没有可取牌则止，只有一张也进入分配。"],
      ["skills.bequeath effects.resolveEffect","gain bequeath","chooseSeat gain","逐张私选接收者，先 gain 再递归。最后一张处理完后 left 减一并重新询问。"],
    ],
  },
  {
    id:"qingguo", name:"倾国", trigger:"构造响应材料时提供闪",
    guard:"按 printed 计算为黑色，实体在手牌或木牛流马储存区，转换名与现牌名不同。",
    cost:"支付一张符合条件的实体。", target:"需要闪的本人或护驾协助窗口。",
    read:"p.hand p.storage g.scenario g.rules", write:"p.hand p.storage g.resolving g.discardPile",
    steps:[
      ["rules.materials rules.conversions filters.printed","-","check convert","不接受已安装的黑色装备。保留原实体 ID，以 as=闪 增加可选响应。"],
      ["rules.responses intent.material responses.answer responses.resolveReply","resolveReply","pay respond","复核响应和支付许可。选中才移入处理区，按闪结算及收束材料，放弃走原请求失败分支。"],
    ],
  },
  {
    id:"luoshen", name:"洛神", trigger:"准备阶段主体，黑色判定后可再发动",
    guard:"拥有洛神，技能执行时未死。与观星并存时观星后压栈，先执行。", cost:"每次可拒绝判定。", target:"自己。",
    read:"p.life g.drawPile g.resolving", write:"p.hand g.resolving g.drawPile g.discardPile",
    steps:[
      ["game.phaseBody skills.skill","phaseBody skill logSkill judgeStart","decide judge","同意才开始一次洛神判定，无牌时结束。"],
      ["judge.judgeResult effects.resolveEffect","judgeResult gain settle skill","face gain continue","读取改判后牌色。黑色先尝试获得仍在处理区的牌，再收束并重新询问。红色仅收束，不再续判。判定后其他窗口可先取走该牌。"],
    ],
  },
  {
    id:"rende", name:"仁德", trigger:"出牌阶段主动，可多次",
    guard:"存在其他存活者及可通过 @canGift 的手牌。", cost:"一次交付一张或多张不同手牌，确认前可取消。", target:"所选牌全部交给同一名其他存活角色。",
    read:"p.hand p.life t.flags g.rules", write:"p.hand t.flags p.hp g.transfers",
    steps:[
      ["rules.activeSkills skills.selectSkill permissions.canGift","selectSkill","chooseCard chooseSeat","逐张选择合规手牌，选定接收者后才能确认。不能选装备或储存牌。"],
      ["skills.selectSkill effects.resolveEffect","logSkill gift","announce give","确认后按选择次序逐张 detach 并 receive。实验桌随后检查赠牌触发。"],
      ["skills.selectSkill game.begin","flag heal","mark heal expire","按一、二标记取已送数量 0/1/2。首次跨越 2 张时记仁德·二并回复自己 1，尚未达标记仁德·一。已达标不再回复，新回合清空。"],
    ],
  },
  {
    id:"jijiang", name:"激将", trigger:"出牌阶段主动用杀，或决斗、南蛮、借刀需要杀时",
    guard:"明置主公或实验主将有技能，当前请求未 called，存在其他明置蜀将。主动还要有合法普通杀目标。",
    cost:"首个答应的蜀将支付实际杀或转换材料。主动选目标可取消，协助人可逐一放弃。", target:"主动由主公选杀目标，借刀沿用指定目标，决斗类沿用原响应。",
    read:"p.general p.role p.concealed t.seat t.attacks g.rules", write:"p.hand g.resolving t.attacks g.stack",
    steps:[
      ["rules.activeSkills rules.lordTargets skills.selectSkill game.transition","selectSkill logSkill request","chooseSeat quota respond","主动确认目标后请求，响应时直接 activate。两者均按当前回合座起递增座次。"],
      ["rules.assistants rules.responses responses.requestHelp","assist request","respond check","主动协助另查主公 @canUse 与杀额度。全拒则主动结束，原响应改为 called 后回到主公，不能重复求助。"],
      ["responses.answer use.commit","-","pay play slash","主动或借刀的成功答复记录协助者打出，由其付款、主公使用并承担来源。保留牌面和材料，只有主动求杀计使用次数。"],
      ["responses.resolveReply responses.helped responses.defended","resolveReply helped duel","respond duel","决斗类只满足一份响应。仍需杀则继续同一方，否则普通决斗换边，南蛮结束该目标。若愚获得版的额外奖励另见 rejijiang。"],
    ],
  },
  {
    id:"wusheng", name:"武圣", trigger:"生成主动及响应杀材料",
    guard:"有武圣，按持有人视角为红色，可转换名与原牌名不同。", cost:"一张手牌、储存牌或已安装装备。", target:"合法杀目标，或需要杀的响应请求。",
    read:"p.hand p.storage p.equipment g.scenario g.rules t.attacks", write:"p.hand p.storage p.equipment g.resolving t.attacks",
    steps:[
      ["rules.conversions rules.materials filters.printed","-","face convert","为红色实体提供 as=杀，保留实体编号。原为火杀或雷杀也可选普通杀。"],
      ["rules.targets rules.responses intent.material use.commit responses.answer","-","range quota pay play respond","用支付后武器与坐骑计算范围和次数。使用走 commit，打出按请求支付，协助和借刀沿各自付款分支。"],
    ],
  },
  {
    id:"paoxiao", name:"咆哮", trigger:"计算杀的次数预算及提交复核",
    guard:"has 判定有效。", cost:"无额外支付，每张杀照常付款。", target:"自己的受限杀，共享普通及属性杀计数。",
    read:"p.general t.attacks g.rules", write:"t.attacks g.modes",
    steps:[
      ["rules.slashBudget rules.targets intent.unlimited","-","quota","令 waived 为真。无 @cardUsable 监听则 unlimited。有监听时以 65535 为基值查询后使用返回的硬上限。"],
      ["use.commit usage.spend","-","check quota","提交复核超限及逐目标额外许可，计次使用按 unlimited 分支登记，强制不计次使用仍走 forced。距离与目标限制保留。"],
    ],
  },
  {
    id:"guanxing", name:"观星", trigger:"准备阶段主体",
    guard:"有技能且未死。此条为初始版，志继获得的另见 reguanxing。", cost:"可放弃。观看后须安排全部取出的牌。", target:"牌堆顶 min(未死人数, 5) 张，取空则提前停止。",
    read:"p.life g.drawPile g.discardPile", write:"g.drawPile g.resolving g.prompt",
    steps:[
      ["game.phaseBody skills.skill skills.stars","skill logSkill stars","decide private reserve","同意后以空 remaining/top/bottom 初始化，依次 takeTop 并移入处理区。"],
      ["skills.stars movement.move","stars","chooseCard reorder continue","每步任选一张余牌放顶或底。余牌为空时逆序 push 顶牌，按选择顺序 unshift 底牌，同时移出处理区。初始版不记录尽置底。"],
    ],
  },
  {
    id:"kongcheng", name:"空城", trigger:"杀、决斗和部分派生目标的合法性检查",
    guard:"有空城且 hand 为空。木牛储存和装备不计手牌。", cost:"无，只读。", target:"自身被选为目标的资格。",
    read:"p.hand p.general", write:"-",
    steps:[
      ["rules.targets rules.canDuel rules.canInstigate intent.allows","-","target","拒绝单体攻击、决斗及离间的被决斗者，离间的发起者不受此项约束。群体自动展开不走同一个单选过滤器。"],
      ["rules.playChoices use.beginTarget effects.resolveEffect weapons.miss","borrow miss","target check","借刀次目标检查还预扣本人最后一张借刀材料，执行 borrow 再查。流离候选走 canDuel，青龙追杀另查空手。"],
    ],
  },
  {
    id:"longdan", name:"龙胆", trigger:"主动出牌及响应枚举时",
    guard:"牌名为闪，或为 aim=other 的攻击牌。", cost:"一张可支付实体，手牌或储存牌。", target:"闪转杀用于合法使用或应杀，单体杀转闪用于本人或代答。",
    read:"p.hand p.storage g.scenario g.rules", write:"p.hand p.storage g.resolving t.attacks",
    steps:[
      ["rules.conversions rules.materials","-","convert","闪只增加普通杀选项。普通、雷、火单体杀增加闪选项。按名称去重，不把万箭转为闪。"],
      ["rules.playChoices rules.responses intent.material use.commit responses.answer","-","pay play respond","按转换后需求、目标和许可过滤。提交时只支付原实体一次，响应按原请求继续。"],
    ],
  },
  {
    id:"mashu", name:"马术", rules:[8,104], trigger:"有向距离 @distance 查询",
    guard:"标准规则 8 绑定马超，实验桌另有规则 104 绑定庞德。只改拥有者出向距离，本人或搭档的武将名命中且未静默。", cost:"无，只读。", target:"从拥有者到其他人的距离。",
    read:"p.general p.life p.equipment g.rules", write:"-",
    steps:[
      ["rules.distances core.distanceQuery core.modify","-","distance","先按座次、坐骑及支付后装备计算基础距离，add(−1) 与其他修改器合并后夹取。死亡座位无穷远，同座返回 0。"],
      ["lab.buildPack lab.guarded","-","check grant","实验桌在夺锐或强化完杀场景额外检查拥有权。复制沿用 8 的订阅，不再复制 104。"],
    ],
  },
  {
    id:"tieji", name:"铁骑", trigger:"单体杀的 apply，构造 attack 后",
    guard:"防具免疫已过，未被 insist 或 unanswerable 直接送往 hit。", cost:"可放弃判定。", target:"此杀的当前目标，每个目标独立处理。",
    read:"u.actor u.target u.insist u.unanswerable g.drawPile", write:"g.resolving g.discardPile g.stack",
    steps:[
      ["use.applyCard judge.startJudge","apply judgeStart attack","decide judge","自己判定。放弃或无判定牌恢复原 attack。"],
      ["judge.judgeResult weapons.defend weapons.hit","judgeResult settle hit attack","face slash","最终红色直接进入 hit，跳过闪与八卦阵，仍走命中武器。黑色返回 attack，正常开防御。"],
    ],
  },
  {
    id:"jizhi", name:"集智", rules:[2], trigger:"使用时，一次 Use 一次",
    guard:"本人或搭档绑定黄月英，owner=actor，信号 family 为锦囊。延时牌不符合。", cost:"无，可放弃。", target:"自己。",
    read:"u.actor u.as g.rules g.drawPile", write:"p.hand g.drawPile g.journal",
    steps:[
      ["use.commit responses.resolveReply core.signal","time bus.open","listen check","取转换后牌面。无懈链也投递使用时。多目标的使用时在按目标分派之前仅投递一次。"],
      ["triggers.runFrame triggers.interpret triggers.primitive","bus.enter bus.eval bus.answer logSkill draw bus.output bus.return bus.close","decide announce draw continue","规则 2 复核失败则记略过，成功才询问。接受后先播报再摸 1，各记一次 output。拒绝走 skip，仍记 return。窗口内所有规则处理完才 close。实验桌决堰临时获得的集智另走 rejizhi。"],
    ],
  },
  {
    id:"qicai", name:"奇才", trigger:"构造有距离上限的非攻击牌目标",
    guard:"has 有效，目标枚举进入 delay 或 remove 的距离分支。", cost:"无，只读。", target:"自己的目标许可，不改变实际距离值。",
    read:"p.general g.scenario g.rules p.delays", write:"-",
    steps:[
      ["rules.targets rules.allowedRange intent.allows","-","range target","把非攻击的普通距离检测视为满足。仍检查可选区域、同名延时、谦逊、@targetInRange 等限制。杀及其他攻击范围查询不受影响。"],
    ],
  },
  {
    id:"zhiheng", name:"制衡", trigger:"出牌阶段主动",
    guard:"至少一张手牌或装备，本回合无制衡标记。", cost:"自选至少一张不重复的手牌或装备，确认前可取消。", target:"自己。",
    read:"p.hand p.equipment t.flags", write:"t.flags p.hand p.equipment g.discardPile g.drawPile",
    steps:[
      ["rules.activeSkills skills.selectSkill","selectSkill","chooseCard option","逐张累积，可继续加选或确认。木牛储存牌不在候选集。"],
      ["skills.selectSkill payment.payment zones.detach","logSkill flag payment","announce mark pay discard","先写日志和标记，整组支付，依次处理离区。失去宝物的载荷不计入支付张数。"],
      ["effects.resolveEffect zones.draw","draw","draw","支付触发的子窗口返回后，若未死摸等于所选张数的牌。无弃光额外奖励。"],
    ],
  },
  {
    id:"jiuyuan", name:"救援", trigger:"救援用牌生效时",
    guard:"仍处于 dying 的主公有救援，救援者为其他明置吴将。", cost:"救援者正常支付救援牌，没有独立询问。", target:"被救主公。",
    read:"p.role p.general p.concealed p.life u.rescuing u.bonus", write:"p.hp p.life g.stack",
    steps:[
      ["rules.canRespond responses.answer","rescue","respond play","救援回应作为 rescuing 的使用，先保留当前救援者及余下座位，再走用牌流程。"],
      ["use.applyCard damage.heal","apply","heal dying","recover 基数为牌面回复量加 use.bonus，其他救援基数为 1，符合条件再加 1。同步回复并裁到上限。体力转正移除该目标剩余 rescue，否则继续求救。"],
    ],
  },
  {
    id:"qixi", name:"奇袭", trigger:"主动用牌枚举",
    guard:"持有人视角黑色牌，可转换成过河拆桥，牌名去重。", cost:"一张手牌、储存或装备，按支付及使用许可过滤。", target:"其他存活且手牌、装备、判定区至少一处有牌者。",
    read:"p.hand p.storage p.equipment p.delays g.rules", write:"g.resolving g.discardPile p.hand p.equipment p.delays g.rng",
    steps:[
      ["rules.conversions rules.targets intent.material","-","convert target","原实体保留，as=过河拆桥。由普通锦囊目标、权限和无懈流程决定能否生效。"],
      ["use.commit use.applyCard use.zoneOptions effects.resolveEffect","counter apply take","pay play take discard","生效后选择随机手牌或明置装备、判定牌，受 @canDiscard 限制，复核后弃置。被抵消时只收束原材料。"],
    ],
  },
  {
    id:"keji", name:"克己", trigger:"进入弃牌阶段前，尚未写入阶段 tick",
    guard:"未检查、未跳过，手牌超过实际可保留量，且有克己、无 usedAttack。", cost:"可选择正常弃牌。", target:"自己的本次弃牌阶段。",
    read:"t.flags t.skipped p.hand p.hp g.rules", write:"t.skipped t.phase g.prompt",
    steps:[
      ["use.commit responses.answer game.enter rules.discardOptions","phase","check limit","本回合座在出牌阶段使用受限攻击或普通响应打出攻击会记 usedAttack。closePlay 返回 2 才询问，没有超额手牌时不询问。"],
      ["game.enter game.advance","logSkill skip phase","decide skip continue","跳过则记录技能、追加跳过标记，以 checked=true 重入并记录 skip。正常选择只重入，避免二次询问。"],
    ],
  },
  {
    id:"kurou", name:"苦肉", trigger:"出牌阶段主动，可多次",
    guard:"有技能，无额外牌数或体力下限检查。", cost:"确认后流失 1 点体力，可在确认前取消。", target:"自己。",
    read:"p.hp p.life", write:"p.hp p.life p.hand g.drawPile",
    steps:[
      ["rules.activeSkills skills.selectSkill damage.lose","selectSkill logSkill loseHp","decide loseHp dying","不写限次标记。先流失体力，可能进入濒死和救援，不触发受伤技能。"],
      ["effects.resolveEffect zones.draw","draw","draw","续体仍能执行且自己未死才摸 2 张，先求救再摸牌。"],
    ],
  },
  {
    id:"yingzi", name:"英姿", rules:[6,7], trigger:"摸牌阶段开窗，随后查询 @drawCount",
    guard:"本人或搭档绑定周瑜，owner=actor。规则 7 另要求同拥有者的规则 6 标记。",
    cost:"无，规则 6 可放弃。", target:"本回合自己的阶段摸牌数。",
    read:"g.ruleMarks g.rules t.seat", write:"g.ruleMarks g.journal",
    steps:[
      ["game.enter triggers.runFrame triggers.interpret triggers.primitive","phase bus.open bus.enter bus.eval bus.answer logSkill bus.output bus.return bus.close","decide announce mark continue","规则 6 复核失败记略过，成功才询问。接受后先播报，再按 (owner,6) 去重写本回合标记，各记一次 output。拒绝走 skip，不写标记。已进入的规则返回后，待本窗口处理完再关闭。"],
      ["game.phaseBody core.drawCount core.modify game.begin","phaseBody","drawCount expire","规则 7 将查询值增加 1，在摸牌主体取数，不生成独立的额外摸牌任务。新回合重置标记。魂姿获得版另见 reyingzi。"],
    ],
  },
  {
    id:"fanjian", name:"反间", trigger:"出牌阶段主动",
    guard:"有手牌、其他存活者且未写反间标记。", cost:"确认前可取消。猜完才随机交出当前一张手牌。", target:"由自己指定另一名存活角色，该角色猜花色。",
    read:"p.hand t.flags g.rng g.rules", write:"t.flags g.rng p.hand p.hp",
    steps:[
      ["rules.activeSkills skills.selectSkill skills.guess","selectSkill logSkill flag guess","chooseSeat mark option","确认后记名并锁定本回合次数。目标在黑桃、红桃、梅花、方块中必选一个。"],
      ["skills.guess zones.randomIndex filters.printed","guess damage","random give reveal damage","若此时自己无手牌则止。随机交出后公开该牌，按接收者视角读取花色，猜错由自己对其造成 1 点普通、不传导伤害。"],
    ],
  },
  {
    id:"guose", name:"国色", trigger:"主动用牌枚举，之后在目标判定阶段执行",
    guard:"持有人视角方块，能转换为乐不思蜀。", cost:"一张手牌、储存或装备。", target:"另一名无同名延时且未受谦逊等限制的存活角色。",
    read:"p.hand p.storage p.equipment p.delays g.rules", write:"p.delays g.resolving g.discardPile t.skipped",
    steps:[
      ["rules.conversions rules.targets intent.material use.commit use.validateTarget","target validate","face convert pay play","以 as=乐不思蜀 使用并保留实体与来源。标准牌面 counterable=false，放置时验证目标但不开无懈。"],
      ["use.applyCard judge.delayed use.validateTarget judge.judgeResult","apply judge target validate counter cancel judgeStart judgeResult settle","delay counter judge skip","生效将实体移到目标判定区。进入判定阶段后移回处理区，以 judging=true 重开目标流程，受 @counterableJudge 控制。被抵消或无判定牌不跳阶段，最终非红桃才跳过出牌。"],
    ],
  },
  {
    id:"liuli", name:"流离", trigger:"单体杀进入目标处理，防具验证之前",
    guard:"目标有流离且尚未 checkedRedirect。按每个候选代价预扣武器、坐骑后测距。",
    cost:"弃一张手牌或装备，可放弃。", target:"自己范围内满足 canDuel 的第三人，排除杀来源、自己和额外目标。实验桌仅在传入 chosen 时排除其中座位，未 insist 时还排除原攻击者对候选的 barred。",
    read:"u.actor u.extra u.chosen u.insist u.checkedRedirect p.equipment p.hand", write:"p.hand p.equipment g.discardPile u.target u.checkedRedirect",
    steps:[
      ["use.commit use.beginTarget rules.attackRange rules.distance rules.canDuel vows.barred","target","range chooseCard chooseSeat","枚举支付牌与替代座位的合法组合。无组合直接继续，放弃以原目标、checkedRedirect=true 重入。"],
      ["use.beginTarget effects.resolveEffect","logSkill discard target","discard redirect","确认先弃牌再以替换目标和 checkedRedirect=true 重入 target，保留攻击者及原材料，新目标不再流离。"],
    ],
  },
  {
    id:"qianxun", name:"谦逊", trigger:"合法目标枚举，另含实验桌延时移动",
    guard:"自己拥有谦逊，牌面名为顺手牵羊或乐不思蜀。", cost:"无，只读。", target:"自己的目标资格。",
    read:"p.general u.as", write:"-",
    steps:[
      ["rules.targets intent.allows","-","target","按生效牌名排除自己，包含转换而来的对应牌。对过河拆桥、兵粮寸断无此过滤。"],
      ["maneuvers.canMove","-","delay target","实验桌巧变移动乐不思蜀时也不允许移至谦逊角色。"],
    ],
  },
  {
    id:"lianying", name:"连营", rules:[3], trigger:"失去最后手牌后",
    guard:"本人或搭档绑定陆逊，事件 actor 为拥有者，投递时由实际手牌离区造成空手。", cost:"无，可放弃。", target:"自己。",
    read:"p.hand g.rules", write:"p.hand g.drawPile g.journal",
    steps:[
      ["zones.detach payment.exchange","bus.open","listen","手牌移出后长度为零时开窗。储存、装备不计手牌。批量换手以最终结果判断，不因中间临时清空而触发。"],
      ["triggers.runFrame triggers.interpret triggers.primitive","bus.enter bus.eval bus.answer logSkill draw bus.output bus.return bus.close","decide announce draw continue","规则 3 复核绑定和 actor，失败记略过，不另查此刻是否仍空手。接受后播报并摸 1，各记一次 output。拒绝走 skip，仍记 return。窗口内所有规则处理完才 close。"],
    ],
  },
  {
    id:"jieyin", name:"结姻", trigger:"出牌阶段主动",
    guard:"至少两张手牌，存在其他明置受伤男性，本回合未用。自己无需受伤。",
    cost:"两张不同手牌，确认前可取消。", target:"另一名存活且明置的受伤男性与自己。",
    read:"p.hand p.general p.hp p.maxHp t.flags", write:"p.hand g.discardPile t.flags p.hp",
    steps:[
      ["rules.activeSkills skills.selectSkill","selectSkill","chooseCard chooseSeat","先私选两张手牌，再选角色，确认后才写本回合标记。"],
      ["skills.selectSkill payment.payment damage.heal","logSkill flag payment heal","mark pay discard heal","整组弃置后自己先回 1，再令对方回 1。各自独立检查死亡和体力上限。"],
    ],
  },
  {
    id:"xiaoji", name:"枭姬", rules:[4], trigger:"经 detach 离开装备区后，逐张投递",
    guard:"本人或搭档绑定孙尚香，装备原拥有者为 actor。", cost:"无，可放弃。", target:"自己。",
    read:"p.equipment g.rules", write:"p.hand g.drawPile g.journal",
    steps:[
      ["zones.detach triggers.dispatch","bus.open","listen equip","删去装备槽，宝物先清载荷，再投递离开装备区后。卸下未受压制的白银狮子且当时受伤，另压回复任务，先于该窗口结算。"],
      ["triggers.runFrame triggers.interpret triggers.primitive","bus.enter bus.eval bus.answer logSkill draw bus.output bus.return bus.close","decide announce draw continue","规则 4 复核失败记略过，通过则每个窗口询问一次。接受后播报并摸 2，各记一次 output。拒绝走 skip，仍记 return。窗口内所有规则处理完才 close。SP 孙尚香觉醒所得由 sk-3007 单独处理。"],
    ],
  },
  {
    id:"jijiu", name:"急救", trigger:"自己回合外的 rescue 响应",
    guard:"当前回合座不是自己，持有人视角为红色且牌名可转换为桃。", cost:"一张手牌、储存或装备。", target:"当前濒死者，允许回合外自救。",
    read:"t.seat p.hand p.storage p.equipment p.life", write:"p.hand p.equipment p.storage p.hp p.life g.resolving",
    steps:[
      ["rules.conversions rules.responses intent.material","rescue","convert respond","仅加入救援桃，复查支付、响应、救援许可与模式限制，不能主动以此回血。"],
      ["responses.answer use.commit use.applyCard damage.heal","apply rescue","pay play heal","以 rescuing 用牌，实体仍由救援人支付。目标仍濒死时回复，可叠加救援。未转正时原救援人可继续响应。"],
    ],
  },
  {
    id:"qingnang", name:"青囊", trigger:"出牌阶段主动",
    guard:"有手牌，未写本回合标记，存在存活受伤者。", cost:"一张手牌，确认前可取消。", target:"一名存活受伤角色，可为自己。",
    read:"p.hand p.hp p.maxHp t.flags", write:"t.flags p.hand g.discardPile p.hp",
    steps:[
      ["rules.activeSkills skills.selectSkill","selectSkill","chooseCard chooseSeat","先选手牌再选目标，候选不含已满体力者。"],
      ["skills.selectSkill payment.payment damage.heal","logSkill flag payment heal","mark pay discard heal","确认先播报和记次，再弃牌并令目标回复 1 点。死亡或已满时不产生实际回复。"],
    ],
  },
  {
    id:"wushuang", name:"无双", trigger:"单体杀构造、防御扣次、决斗发起与每次换边",
    guard:"当前出杀者或本轮决斗的伤害来源拥有无双。", cost:"自动生效。", target:"对方额外支付一份闪或杀。",
    read:"p.general u.empowered a.needed", write:"a.needed g.stack",
    steps:[
      ["use.applyCard skills.selectSkill","apply attack duel","slash duel respond","单体杀的基础 needed 为 2，与实验桌肉林按或合并，强化另加 1。普通决斗和离间按首位来源设置 needed。南蛮不加倍。"],
      ["responses.defended judge.judgeResult responses.helped","attack miss duel helped","respond continue","闪、协助闪或红色八卦成功只减一份，仍需闪则重新防御。决斗先由同一方补足两次，再交换来源并重新查询无双。"],
      ["responses.resolveReply","hit damage","slash damage","中途无法或不愿继续应答即按命中或决斗失败处理。已付材料不返还。"],
    ],
  },
  {
    id:"lijian", name:"离间", trigger:"出牌阶段主动",
    guard:"有手牌或装备，未用，存在合法的有序男性组合。", cost:"一张手牌或装备，确认前可取消。", target:"两名不同的其他明置存活男性。第一人为来源，第二人先出杀且须可被决斗。",
    read:"p.general p.hand p.equipment t.flags", write:"t.flags p.hand p.equipment g.discardPile p.hp",
    steps:[
      ["rules.activeSkills rules.canInstigate skills.selectSkill","selectSkill","chooseCard chooseSeat target","先选代价再依次选两人。第一人必须存在可选第二人，实验桌另查第一人对第二人的 barred。"],
      ["skills.selectSkill payment.payment responses.defended","logSkill flag payment duel","pay discard mark duel","确认、记次、支付后直接开 duel。无实体决斗和无懈链。第一人有无双则第二人先出两杀，之后按决斗轮转。"],
      ["responses.resolveReply","damage","damage","未能响应者受当轮来源的普通非传导伤害，基础 1，适用裸衣时另加 1。"],
    ],
  },
  {
    id:"biyue", name:"闭月", rules:[1], trigger:"未跳过的结束阶段入口 end",
    guard:"本人或搭档绑定貂蝉，owner=actor，监听到达时仍符合资格。", cost:"无，可放弃。", target:"自己。",
    read:"t.seat t.skipped g.rules", write:"p.hand g.drawPile g.journal",
    steps:[
      ["game.enter zones.trace triggers.dispatch triggers.runFrame","phase bus.open bus.enter","listen check","阶段主体先入栈，随后由时机投递规则 1。进入时复核拥有者，失败记略过，不询问也不排 return。"],
      ["triggers.interpret triggers.primitive triggers.runFrame","bus.eval bus.answer logSkill draw bus.output bus.return bus.close","decide announce draw continue","接受后先播报再摸 1，两次操作各记一次 output。拒绝走 skip，仍记 return。窗口内所有规则处理完才 close。"],
    ],
  },
];
