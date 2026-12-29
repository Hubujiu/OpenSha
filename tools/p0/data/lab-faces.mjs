export const faces = [
  {
    id:"bazhen", name:"八阵", trigger:"防具查询与闪需求",
    guard:"实验桌防具栏无实体、拥有八阵且防具不受压制。防御判定还要求攻击未忽略防具。",
    cost:"可放弃判定而自行响应。", target:"自己的闪，包括为他人护驾。",
    read:"p.equipment a.ignoreArmor a.needed", write:"g.resolving g.discardPile g.stack",
    steps:[
      ["rules.item weapons.defend responses.assist","attack assist judgeStart","armor decide judge","防具查询返回八卦阵，无实体进入装备栏。自己防御先考虑护驾，协助者也可选择判定。"],
      ["judge.judgeResult","judgeResult attack evade miss helped assist","respond continue","红判抵一份闪，需求未满则继续防御，已满转 miss。黑判回实体响应。协助时成功转 helped，失败转已检查的 assist。"],
    ],
  },
  {
    id:"huoji", name:"火计", trigger:"出牌材料转化",
    guard:"有效牌面非黑，材料来自手牌或存牌。",
    cost:"一张符合条件的实体按火攻使用，后续同花色弃牌另付。", target:"按火攻检查持手牌者，自指需扣除自己的当前材料后仍有手牌。",
    read:"p.hand p.storage g.rules", write:"p.hand p.storage g.resolving g.discardPile p.hp",
    steps:[
      ["filters.variation rules.conversions rules.targets use.commit","-","convert play target","按 printed 生成火攻选项，再走正常权限、支付、目标和无懈链。"],
      ["use.applyCard effects.resolveEffect","apply show discard damage","reveal discard damage","由目标展示手牌，使用者可另弃同花色手牌以造成 1 点火焰伤害。拒弃或不能弃时结束。"],
    ],
  },
  {
    id:"kanpo", name:"看破", trigger:"无懈可击响应材料枚举",
    guard:"实验桌技能有效，手牌或存牌按持有者视角为黑。",
    cost:"一张实体作为无懈可击。", target:"当前无懈请求关联的用牌目标。",
    read:"p.hand p.storage g.rules g.prompt", write:"p.hand p.storage g.resolving g.stack",
    steps:[
      ["filters.variation rules.conversions rules.responses","counter","face convert counter","添加无懈转换名，通过实际响应许可、封手和请求类型过滤。"],
      ["responses.answer responses.resolveReply responses.followCounter","resolveReply counter settle","pay counter continue","以实体应答并沿同一无懈链翻转有效性，后续可再被抵消。"],
    ],
  },
  {
    id:"lianhuan", name:"连环", trigger:"出牌时梅花转化或重铸",
    guard:"自己手牌或存牌的有效花色为梅花，满足对应使用或重铸权限。",
    cost:"一张实体。", target:"使用时为铁索连环的一至两名合法目标，重铸不选目标。",
    read:"p.hand p.storage g.rules p.linked", write:"p.hand p.storage p.linked g.discardPile",
    steps:[
      ["filters.variation rules.playChoices rules.targetLimit","-","convert chooseSeat option","提供铁索连环及其重铸候选，额外目标按合法组合展开。"],
      ["use.applyCard game.transition","apply draw resume","link discard draw","正常使用对各有效目标切换横置。重铸按实体弃置并摸 1，不进入使用目标链。实验桌重铸装备类实体还会播报怀柔，动作不保留转化名。"],
    ],
  },
  {
    id:"oldniepan", name:"涅槃", trigger:"进入濒死，求桃队列处理前",
    guard:"仍处于 dying，拥有涅槃且未写 spent。",
    cost:"可放弃，接受消耗限定技并清空自己的所有区域。", target:"自己。",
    read:"p.life p.spent p.maxHp p.hp", write:"p.spent p.hand p.fields p.equipment p.storage p.delays p.linked p.faceDown p.hp p.life g.discardPile",
    steps:[
      ["damage.distress reactions.allowRevival reactions.reaction","rescue ability.涅槃 logSkill ability.复原","dying decide awaken","求桃帧上方追加可选复原。接受仍复核濒死状态才写消耗。"],
      ["zones.clearZones reactions.reaction damage.heal","-","discard link flip draw heal","清附牌、手牌、存牌、装备和判定区，解除横置并翻正。摸 3，再按 max(0,min(3,上限)−当前体力) 回复，原求桃流程复核状态。"],
    ],
  },
  {
    id:"duanliang", name:"断粮", trigger:"转换候选及兵粮寸断距离检查",
    guard:"黑色基本牌或装备牌可转换，含可枚举的已装备实体。距离扩展另看双方当前手牌数。",
    cost:"转换时一张实体。", target:"合法的其他角色，不能已有同名延时。",
    read:"p.hand p.storage p.equipment p.delays g.rules", write:"p.hand p.storage p.equipment p.delays g.resolving g.discardPile t.skipped",
    steps:[
      ["filters.printed filters.variation rules.materials","-","convert face","先于 inHand 检查判断材料，加入兵粮寸断。"],
      ["filters.longShot rules.targets use.applyCard use.validateTarget judge.delayed judge.judgeResult","apply judge target validate counter judgeStart judgeResult settle","distance delay counter judge skip","原生及转化的兵粮寸断在目标手牌数不少于自己时可超出通常距离。标准牌面放置时不可无懈，判定阶段才检查 @counterableJudge。未抵消且最终判定非梅花时跳过摸牌。"],
    ],
  },
  {
    id:"jiezi", name:"截辎", trigger:"他人的摸牌阶段被实际跳过",
    guard:"实验桌活着的截辎持有者，且不是被跳过阶段的当前座。",
    cost:"强制。", target:"自己。",
    read:"t.skipped p.faceDown p.life", write:"p.hand g.stack",
    steps:[
      ["game.begin game.enter reactions.skippedPhase jobs.each","phase logSkill draw","skip listen draw","单阶段跳过或背面整回合跳过时均调用。每位其他持有者依座序播报并摸 1。正常进入摸牌阶段后只替换摸牌内容不触发。"],
    ],
  },
  {
    id:"luanji", name:"乱击", trigger:"出牌阶段枚举双材料",
    guard:"实验桌有乱击，手牌和存牌合集中存在两张不同且有效花色相同的实体。",
    cost:"恰好两张同花色牌，共同支付一次。", target:"万箭齐发的其他未死亡合法目标。",
    read:"p.hand p.storage g.rules", write:"p.hand p.storage g.resolving p.hp",
    steps:[
      ["rules.materials filters.sameSuit vm.rule","-","chooseCard face convert","按索引递增枚举无序对，按 printed 花色和 sameSuitPair 校验，首张作锚点并保留双材料。"],
      ["use.commit use.targets use.applyCard","time target apply attack","pay target respond","一次提交万箭齐发，逐个目标走防御链，双材料在整次结算后收束。"],
    ],
  },
  {
    id:"xueyi", name:"血裔", trigger:"实验桌手牌上限查询",
    guard:"本人为指定主将且血裔有效。", cost:"常驻。", target:"自己。",
    read:"g.scenario p.general p.hp p.life t.flags", write:"-",
    steps:[
      ["rules.turnLimit filters.extendedLimit filters.isCaptain vm.rule","-","mode count limit","统计除自己外未死亡群势力人数 K，clanLimit 在基础体力上加 2K 再扣妄尊并截到非负。庸肆特殊上限分支先返回。"],
    ],
  },
  {
    id:"wansha", name:"完杀", trigger:"本回合每个濒死响应的合法性检查",
    guard:"当前回合座未死亡且拥有完杀，含临时 finalBlow。",
    cost:"无需主动支付。", target:"所有尝试救援者。",
    read:"t.seat p.life p.finalBlow g.prompt", write:"-",
    steps:[
      ["filters.rescueAllowed rules.responses vm.rule","rescue","dying suppress respond","按 canRescue 仅放行回合座本人及濒死者，仍要通过其他救援限制。基础完杀不自行写 pressure，极略取得时另有封锁路径。"],
    ],
  },
  {
    id:"weimu", name:"帷幕", trigger:"使用目标枚举、最终名单过滤及延时转移检查",
    guard:"本人拥有帷幕，目标牌为锦囊或延时，材料非空且按使用者视角逐张均为黑色。",
    cost:"强制。", target:"将本人排除出该牌的合法目标。",
    read:"u.materials u.actor u.card p.general g.rules", write:"-",
    steps:[
      ["filters.forbidden filters.eligible rules.targets use.commit judge.transfer","target transfer","face suppress target","按真实材料检查，混色和无材料不命中。单选时过滤，群体使用在构建实际目标名单时再滤，闪电转移也校验。"],
    ],
  },
  {
    id:"jiuchi", name:"酒池", trigger:"主动使用与濒死自救材料枚举",
    guard:"手牌或存牌按持有者视角为黑桃，有酒池。",
    cost:"一张黑桃实体视为酒。", target:"自己。",
    read:"p.hand p.storage t.drank g.rules", write:"t.drank t.wine p.hand p.storage p.hp",
    steps:[
      ["filters.variation rules.conversions rules.targets rules.responses","-","face convert check","加入酒候选，主动仍受饮酒次数限制，求桃时仅按酒的自救许可。"],
      ["use.commit use.applyCard","apply","play damageValue heal","普通用酒按原规则记饮酒和后续攻击加成。救援用酒走回复。"],
    ],
  },
  {
    id:"roulin", name:"肉林", trigger:"单体杀生效构建 Attack 时",
    guard:"杀的使用者有肉林且对方女性，或受杀者有肉林且使用者女性。",
    cost:"强制。", target:"本次杀的防御者。",
    read:"p.general u.empowered", write:"a.needed",
    steps:[
      ["filters.doubleDodge use.applyCard responses.defended","apply attack evade","slash respond count","双向条件与无双按或合并，基础闪数改为 2，不重复叠加，另算 empowered。每抵消一份才继续下一份。"],
    ],
  },
  {
    id:"hongyan", name:"红颜", trigger:"按持有者读取 printed 牌面",
    guard:"实验桌持有者有红颜，实体原花色为黑桃。",
    cost:"强制只读。", target:"该角色视角下的牌，包括天香成本、改判及自身判定。",
    read:"g.scenario g.rules p.general", write:"-",
    steps:[
      ["filters.printed judge.judgeResult reactions.transferWound","-","face","先替为红桃，再应用 @suit 和 @rank。只影响调用 printed 的读取，牌库定义与其他人视角保持原值。"],
    ],
  },
  {
    id:"guidao", name:"鬼道", trigger:"逐座改判窗口",
    guard:"未被极略抢先，自己有鬼道且未走鬼才分支，有可响应的黑色手牌或已装备牌。",
    cost:"以一张有效黑色实体替换，可不改。", target:"当前判定。",
    read:"p.hand p.equipment t.lockedHand g.resolving", write:"p.hand p.equipment g.resolving g.chenDing g.fate",
    steps:[
      ["judge.replaceJudge filters.retrialCards filters.printed","replaceJudge","private chooseCard retrial","按 printed 过滤黑牌，封手只排手牌，另验响应权限。放弃原样进入下一座。"],
      ["judge.swapJudge","swapJudge replaceJudge judgeResult","gain reserve retrial","脱离新牌，旧判定牌归改判人，新牌进处理区并同步判定引用，再按余下座位继续改判。"],
    ],
  },
];
