export const spirit = [
  {
    id:"qixing", name:"七星", trigger:"实验桌发起始手牌后，以及自己未跳过的摸牌阶段主体后",
    guard:"开局有七星且能取得七张，交换时仍存活并持有技能。",
    cost:"开局取七张。可交换零至多对牌，不强制换牌。", target:"自己手牌和私有的星。",
    read:"p.hand p.fields p.life g.drawPile", write:"g.drawPile p.fields p.hand g.transfers",
    steps:[
      ["identity.deal weather.openingStars deposits.privateFields","matching.七星","reserve pile private","取顶七张经处理区入附属区，数量不足抛错。星内容只对自己可见，先排开局交换。"],
      ["game.enter deposits.matching deposits.swapDeposits","phaseBody matching.七星","chooseCard private exchange","开局及摸牌主体后逐对密选原手牌与原星。每边不重复，未配对不能结束。最后先存后取，刚取得的牌不能作为本次支付。"],
    ],
  },
  {
    id:"kuangfeng", name:"狂风", trigger:"实验桌自己结束阶段，在大雾前，及后续伤害调整",
    guard:"有七星且有星，执行时仍有狂风并存活。",
    cost:"选星前可放弃，支付一张星。", target:"任一存活者，可选自己。",
    read:"p.fields p.life g.sky d.nature", write:"p.fields g.sky g.discardPile",
    steps:[
      ["reactions.specialPhase weather.endWeather weather.chooseStars weather.forecast","forecast.狂风","chooseCard chooseSeat pile discard mark","私选一星再指定一人，核验星仍在且目标唯一。写 wind 后弃星，不覆盖已有雾。"],
      ["damage.damage weather.weatherDamage weather.clearSky","applyDamage","damageValue expire","天气阶段正火伤对风目标加 1，若同有雾则归零。雷伤不改。拥有者下次回合开始、死亡或断肠清除。"],
    ],
  },
  {
    id:"dawu", name:"大雾", trigger:"实验桌自己结束阶段，在狂风后，及后续伤害调整",
    guard:"有七星、仍有星、存活且仍有大雾。",
    cost:"选第一张前可放弃，选多少人就须支付多少张不同星。", target:"一至多名不重复存活者，可含自己。",
    read:"p.fields p.life g.sky d.nature", write:"p.fields g.sky g.discardPile",
    steps:[
      ["weather.endWeather weather.chooseStars weather.forecast","forecast.大雾","private chooseCard chooseSeat check discard mark","先私选一组星，数量不超过存活人数，再逐个选等量目标。齐备后一起写 fog 并整批弃星，保留 wind。"],
      ["damage.damage weather.weatherDamage weather.clearSky","applyDamage","prevent expire","天气阶段将受雾者正的非雷伤害归零，优先于狂风和消耗橘。拥有者下回合开始、死亡或断肠清除。"],
    ],
  },
  {
    id:"wushen", name:"武神", trigger:"实验桌使用和响应材料枚举、杀预算及单体杀提交",
    guard:"手牌或储牌经 printed 修正为红桃。不可响应还要求自己付款且没有显式 materials 数组。",
    cost:"强制改变单牌牌面，实际支付该实体。", target:"按杀的其他合法性条件选择。",
    read:"p.hand p.storage u.actor u.materials t.attacks", write:"u.unanswerable p.hand p.storage g.resolving",
    steps:[
      ["rules.materials filters.forcedStrike filters.heartStrike filters.longShot rules.slashBudget","-","face convert range quota","红桃作为普通杀，优先于通常单牌牌名和可选转换。单实体红桃杀可放开距离和杀预算。"],
      ["use.commit use.applyCard","apply hit","suppress slash quota","满足自行支付的单体杀条件时标为不可响应并取消扣次，生效直接走 hit，不问闪。"],
    ],
  },
  {
    id:"new_wuhun", name:"武魂", trigger:"实验桌受伤结算后记录梦魇，自己死亡确定之前",
    guard:"受伤后自己仍 alive、来源非空且未死才记。选择时无既有 fate，其他未死者中存在正梦魇。",
    cost:"强制由将死者指定，只有一名候选也要应答。", target:"除自己外梦魇最多的一名未死者。",
    read:"p.life p.nightmares g.fate d.source g.transfers", write:"p.nightmares g.fate g.verdictAt p.life p.hp g.changes",
    steps:[
      ["skills.afterDamage sentence.markDream sentence.candidates","afterDamage","count record","按本笔实际受伤点数给来源追加梦魇，尚未完成 afterDamage 的致死一击不在选择依据内。"],
      ["identity.fall sentence.chooseFate effects.resolveEffect","sentence judgeStart","death chooseSeat judge","死亡前定人并记 chosen，预排其判定后先完成武魂持有者自己的死亡。无候选直接按通常死亡。"],
      ["judge.startJudge judge.swapJudge judge.judgeResult sentence.resolveFate","swapJudge judgeResult execution","retrial check death","跟随改判更新实体，记裁决时账本位置。无牌、桃或桃园结义记 spared，其他记 doomed。执行时复验后无来源直接死亡，记录 kind 8，不开普通求救。"],
    ],
  },
  {
    id:"shelie", name:"涉猎", trigger:"实验桌摸牌阶段主体最先检查的摸牌替代",
    guard:"有涉猎且牌堆或弃牌堆有牌。",
    cost:"可正常摸牌。发动后替代正常摸牌且必须每种出现的原花色各取一张。", target:"自己。",
    read:"g.drawPile g.discardPile p.life", write:"g.resolving g.drawPile g.discardPile p.hand g.patterns",
    steps:[
      ["economy.specialDraw inspection.gather inspection.inspection","draw logSkill inspection.涉猎","option reserve reveal","普通路线按 drawCount 摸。发动则取顶至多 5 张，逐张进入处理区并公开，耗尽则止。"],
      ["inspection.inspection patterns.witness zones.settle","inspection.分色","chooseCard face record gain discard","每次只列尚未选中花色的牌，选至花色种类耗尽。记录原组和选择，按原展示顺序将选中牌收手、余牌结清。"],
    ],
  },
  {
    id:"gongxin", name:"攻心", trigger:"实验桌自己出牌阶段主动，每回合一次",
    guard:"其他存活者有手牌，尚未使用。",
    cost:"选人前可取消，选定即用次数。观看后可不处理牌。", target:"一名他人及其一张原花色红桃手牌。",
    read:"p.hand p.life t.flags", write:"t.flags p.hand g.drawPile g.discardPile g.patterns",
    steps:[
      ["actions.activeTalents inspection.inspection inspection.privateHand","inspection.攻心 flag logSkill inspection.观看","chooseSeat mark private chooseCard","先记次数再私看全手牌，只有原红桃可选，未选牌不公开。"],
      ["inspection.inspection patterns.witness","inspection.展示 inspection.弃置 inspection.置顶","reveal option record discard reorder","指定后公开该牌，必选弃置或置顶。记选择凭据，前者记对方弃牌，后者经处理区移到顶端。"],
    ],
  },
  {
    id:"xinjuejing", name:"绝境", trigger:"实验桌进入濒死救援窗口、成功脱离濒死及手牌上限查询",
    guard:"有绝境，脱离时此前为 dying 且回复后体力转正。",
    cost:"强制。", target:"自己。",
    read:"p.life p.hp p.maxHp t.flags", write:"p.hand",
    steps:[
      ["damage.distress damage.heal soul.brink","distress draw","dying heal draw","进入救援前与救回至正体力各独立播报并摸 1。仍非正体力的回复不触发第二次。"],
      ["filters.extendedLimit","-","limit","通常手牌上限公式固定加 2。"],
    ],
  },
  {
    id:"relonghun", name:"龙魂", trigger:"实验桌用牌或响应的材料枚举和实际提交",
    guard:"按修正后同花色分组，可用手牌、储牌、已装装备。保留原有牌面选项。",
    cost:"单张或两张同花色实体。", target:"按对应牌使用或响应，双黑追加弃当前回合角色一张。",
    read:"p.hand p.storage p.equipment u.as u.materials t.seat", write:"p.hand p.storage p.equipment g.resolving g.patterns u.bonus g.discardPile",
    steps:[
      ["rules.materials soul.dragonForms filters.printed","-","face convert play respond","红桃为桃，方块为火杀，梅花为闪，黑桃为无懈可击。原名已相同不重复列单牌转换，每一对同花实体仍列选项。"],
      ["use.commit responses.answer soul.dragon use.applyCard","apply attack","pay record heal damageValue","按实际付款者核对转换名和每张花色并记实体。双红用牌 bonus 加 1，强化桃的回复（含救援）或火杀伤害。"],
      ["responses.resolveReply responses.followCounter soul.blackPair use.zoneOptions","resolveReply counter blackPair take","counter respond random discard","双梅花闪在答复时、双黑桃无懈在各自逆序收束时触发。自己非回合座且双方未死，有候选须盲弃回合座一张手牌或指定装备。"],
    ],
  },
];
