// Local skill ID, main runtime symbols, reviewed differences or scope limits.
export const baseDifferences = [
  ["hujia","responses.assist responses.answer responses.resolveReply responses.helped responses.defended","协助者实际出闪时，打出事件归协助者。主公的防御需求直接减一，不再为主公生成一条打出闪的事件。依赖打出者身份的联动需分开核对。"],
  ["fankui","skills.afterDamage use.zoneOptions","只从来源的手牌或装备区取牌，不能取判定区的牌。若来源是自己，连手牌选项也排除，只能收回可取得的装备。"],
  ["ganglie","skills.afterDamage judge.judgeResult skills.retaliate","伤害没有来源或来源已死时，连判定机会也省略。若来源在判定期间死亡，后续不会再要求弃牌或反击。"],
  ["yiji","skills.bequeath view.perspective","原描述允许先看两张再分配。当前虽先保留两张，首次选人时只显示第一张，第二张要等第一张交付后才显示。多点伤害中放弃一次会结束剩余次数。"],
  ["qingguo","rules.materials rules.conversions","原描述限定手牌。当前黑色木牛流马储存牌也可转为闪，已装入装备栏的黑牌仍不在范围内。"],
  ["jijiang","responses.answer responses.resolveReply responses.helped use.commit","代为出杀时，协助者支付并留下打出记录。主动求杀和借刀把主公作为使用者提交，决斗及南蛮只消耗一份应杀需求，主公没有额外的打出记录。"],
  ["paoxiao","rules.slashBudget use.commit","没有 @cardUsable 监听时免除出杀次数上限。若牌包注册此查询，改以 65535 为查询初值并服从返回上限，仍可能被限制。"],
  ["tieji","use.validateTarget use.applyCard judge.judgeResult","实际询问在防具免疫检查之后。目标已免疫，或该杀已被标成不可响应而直接进入命中时，均没有铁骑判定机会。"],
  ["zhiheng","rules.activeSkills skills.selectSkill game.begin","确认至少要选一张手牌或已安装装备，木牛流马储存牌不计入候选。限次标记存在回合内，进入出牌阶段时不会单独重置。"],
  ["jiuyuan","rules.canRespond responses.answer use.applyCard","加回复量只在救援用牌分支计算，目标须仍为濒死主公，施救者须是明置的其他吴将。普通回复分支不检查救援。"],
  ["keji","game.enter rules.discardOptions use.commit responses.answer","未在出牌阶段用杀或打出杀仍须有手牌超限才询问。未超限时照常进入弃牌阶段，不记主动跳过，阶段时机也因此不同。"],
  ["fanjian","skills.guess filters.printed","猜完后从当时的手牌随机交出一张。展示的是该实体，是否猜对则按接收者视角的有效花色判断，花色修正可能改变结果。"],
  ["liuli","use.beginTarget rules.attackRange rules.distance","按扣除代价后的武器和坐骑计算可转目标。改指后沿用已检查流离的标记，即使新目标也有流离，仍不能再次转移这次杀。"],
  ["qingnang","rules.activeSkills skills.selectSkill","实际目标必须存活且受伤，可选自己。全场满体力时没有青囊入口，也不能为弃牌而指定满体力者。"],
  ["lijian","rules.canInstigate skills.selectSkill effects.resolveEffect responses.defended","原描述由后选者向先选者发起决斗。当前方向相反，先选者是来源，后选者先出杀，首轮无双也查先选者。支付后直接进入决斗应答，跳过通常的用牌与无懈窗口。"],
];
