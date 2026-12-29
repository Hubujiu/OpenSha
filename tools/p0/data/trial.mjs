export const trials = [
  {
    id:"stdxiaoguo", name:"骁果", trigger:"他人的结束阶段入口",
    guard:"实验桌角色有无前缀骁果，当前座存活，手中有基本牌。", cost:"可弃一张基本手牌。", target:"结束阶段的当前座。",
    read:"p.hand p.equipment p.life t.seat", write:"p.hand p.equipment g.discardPile p.hp",
    steps:[
      ["traits.phaseTraits traits.resolveTrait","trait.骁果 logSkill discard","decide pay discard","按从当前座起的座序处理持有者。选择基本牌才播报并弃掉，接着由对方应战。"],
      ["traits.resolveTrait","trait.应战 discard damage","option discard damage","对方弃一张手中装备牌或已装备实体即可结束，没有装备或拒弃则受到发动者 1 点普通伤害。这一路没有弃装备后给乐进摸牌的步骤。"],
    ],
  },
  {
    id:"xunxun", name:"恂恂", trigger:"自己的摸牌阶段入口，在主体前",
    guard:"有可取的牌堆或弃牌堆。", cost:"可放弃，不替代正常摸牌。", target:"牌堆顶至多四张。",
    read:"g.drawPile g.discardPile t.phase", write:"g.drawPile g.discardPile g.resolving g.rng",
    steps:[
      ["traits.phaseTraits traits.resolveTrait","trait.恂恂 logSkill stars","decide private reserve","接受设置 look=4、keep=2，逐张取至处理区或牌源用尽。"],
      ["skills.stars","stars","chooseCard reorder","私选顶底和顺序，顶端固定 min(2,实际数) 张，其余到底。全部选完才放回，之后进入原摸牌流程。"],
    ],
  },
  {
    id:"wangxi", name:"忘隙", trigger:"与另一人之间实际造成或受到伤害，每点一次",
    guard:"来源非空且不同于目标，双方未死亡，轮到的主人仍有技能。",
    cost:"每点可单独拒绝。", target:"本人和另一方。",
    read:"d.source d.target p.life", write:"p.hand g.stack",
    steps:[
      ["damage.damage traits.damageTraits","trait.忘隙","listen count","双方都有时先压受伤者再压来源，来源先执行。left 用实际伤害点数。"],
      ["traits.resolveTrait","trait.忘隙 logSkill draw","continue decide draw","每次先保留下一个点，再询问。接受时本人先摸 1、另一方再摸 1，拒绝不跳过余点。"],
    ],
  },
  {
    id:"stdshushen", name:"淑慎", trigger:"实际回复体力后，每点一个机会",
    guard:"主人有效，至少还有一名其他未死亡座位。",
    cost:"各点可拒绝。", target:"每次任选一名其他未死亡者，可重复同一目标。",
    read:"p.hand p.life p.hp", write:"g.stack p.hand",
    steps:[
      ["damage.heal traits.healedTraits traits.resolveTrait","trait.淑慎","count chooseSeat continue","按实际回复量设置 left，下一点在当前选择之后再重算人选和手牌数。"],
      ["traits.resolveTrait vm.rule","logSkill draw","announce draw","按 relief，选定时目标无手牌摸 2，有手牌摸 1。拒绝只跳过本点。"],
    ],
  },
  {
    id:"shenzhi", name:"神智", trigger:"自己准备阶段入口",
    guard:"有技能且手牌非空，执行时按当时手牌数 N 计算。",
    cost:"可弃尽手牌。", target:"自己。",
    read:"p.hand p.hp t.phase", write:"p.hand g.discardPile p.hp",
    steps:[
      ["traits.phaseTraits traits.resolveTrait vm.rule","trait.神智","decide count","在同阶段妄尊前处理。按 sacrifice 冻结是否回复，N≥当前 hp 即满足。"],
      ["traits.resolveTrait payment.payment","logSkill payment heal","pay discard heal","接受则整组支付所有手牌，仅满足阈值时再回复 1。不满足仍可选择弃尽。"],
    ],
  },
  {
    id:"stdkuangfu", name:"狂斧", trigger:"自己出牌阶段首次用杀对他人实际造成伤害后",
    guard:"本人是非空来源，与受伤者不同，尚无狂斧回合标记。",
    cost:"强制，判定不利时失去 1 点体力。", target:"自己。",
    read:"d.source d.slash p.hp t.seat t.phase t.flags", write:"t.flags p.hp p.hand",
    steps:[
      ["damage.damage traits.damageTraits traits.resolveTrait","trait.狂斧 draw loseHp","mark count draw loseHp","入队即标记，结算时比较当前体力。受伤者严格少于自己则自己摸 2，否则失去 1 点体力。多点伤害只执行一次。"],
    ],
  },
  {
    id:"yaowu", name:"耀武", trigger:"杀伤害入栈后、应用伤害前",
    guard:"有来源，持有者存活，有至少一张材料且所有实体按来源视角均非黑，来源在结算时仍存活。",
    cost:"强制，受益者有伤可选效果。", target:"伤害来源。",
    read:"d.source d.materials d.card d.slash p.life p.hp p.maxHp", write:"p.hand p.hp g.stack",
    steps:[
      ["effects.resolveEffect traits.beforeDamageTraits filters.printed","damage applyDamage trait.耀武","listen face check","在 applyDamage 上方安排，先查材料再进入来源的选择。"],
      ["traits.resolveTrait","logSkill heal draw","option heal draw","来源有伤时自己选择摸 1 或回复 1，无伤直接播报并摸 1。之后才继续原伤害。"],
    ],
  },
  {
    id:"reyicong", name:"义从", rules:[101,102], trigger:"双向 @distance 查询",
    guard:"规则 101 要求 owner 为起点，102 要求 owner 是终点且 hp≤2。",
    cost:"常驻。", target:"自己到他人，以及他人到自己的距离。",
    read:"p.hp p.general g.rules", write:"-",
    steps:[
      ["lab.extra rules.distances core.distanceQuery","-","distance check","出向恒加 −1，低体力时入向再加 1。两项按方向分别判定，低体力不关闭出向减距。"],
    ],
  },
  {
    id:"xinfu_jijie", name:"机捷", trigger:"自己出牌阶段主动，受回合标记限制",
    guard:"实验桌可发动且摸弃两堆合计非空。",
    cost:"发动即用掉机会，看到牌后须分配。", target:"任一未死亡座位，可含自己。",
    read:"g.drawPile g.discardPile t.flags p.life", write:"t.flags g.drawPile g.discardPile g.resolving p.hand g.rng",
    steps:[
      ["rules.activeSkills game.transition traits.resolveTrait zones.takeBottom","resume trait.机捷","mark private reserve","主动分流直接写标记并播报。必要时重洗，从底取一张到处理区，只有自己在提示中看到牌。"],
      ["traits.resolveTrait effects.resolveEffect","gain trait.急援","chooseSeat gain continue","选定座位取得该牌。若交给他人且有急援则额外排入一次急援。"],
    ],
  },
  {
    id:"xinfu_jiyuan", name:"急援", rules:[103], mixed:true, trigger:"赠牌给他人后、机捷分给他人后，或濒死信号",
    guard:"原生部分要求他人未死亡，交付时本人持有。规则 103 由绑定主人在濒死时选择。",
    cost:"每次均可拒绝。", target:"受赠者或当前濒死角色。",
    read:"g.rules p.life p.general", write:"g.stack p.hand g.drawPile g.journal",
    steps:[
      ["effects.resolveEffect traits.giftTraits traits.resolveTrait","gift gain trait.急援 logSkill draw","listen decide draw","完整 gift 交付后排一次，机捷 gain 有独立接续。接受则播报并令受赠者摸 1。直接移动不会普遍触发。"],
      ["lab.extra triggers.dispatch triggers.runFrame triggers.interpret triggers.primitive","bus.open bus.enter bus.eval bus.answer logSkill draw bus.output bus.return bus.close","dying decide announce draw continue","濒死时不需先有赠牌。规则 103 复核失败记略过，通过后询问拥有者。接受则播报并令信号 actor 摸 1，各记一次 output。拒绝走 skip，仍记 return。窗口内所有规则处理完才 close。"],
    ],
  },
  {
    id:"rewangzun", name:"妄尊", trigger:"他人准备阶段入口",
    guard:"当前座仍存活，主人当前 hp 严格小于当前座 hp。",
    cost:"强制。", target:"持有者摸牌，若对方是实验桌主将还改其上限。",
    read:"p.hp p.life g.scenario t.seat", write:"p.hand t.flags",
    steps:[
      ["traits.phaseTraits traits.resolveTrait vm.rule","trait.妄尊 logSkill draw","check count draw mark","按 tribute 计算差异。条件失败无事件，普通目标使自己摸 1，主将使自己摸 2 并记妄尊一次。"],
      ["filters.extendedLimit","-","limit expire","当前回合座的 clanLimit 每个妄尊标记扣 1，回合切换清除，庸肆替代上限路径另算。"],
    ],
  },
  {
    id:"retongji", name:"同疾", trigger:"实验桌杀进入 beginTarget，尚未 guarded",
    guard:"持有者存活，既非杀来源也非当前目标，原目标弃牌后能攻击到他。仅在传入 chosen 时排除其中座位，不另查 extra、空城或 barred。",
    cost:"由原目标决定弃一张自己的手牌或装备，或保留目标。", target:"满足条件的同疾持有者。",
    read:"u.actor u.target u.chosen u.guarded p.hand p.equipment p.life", write:"p.hand p.equipment g.discardPile u.target u.guarded g.stack",
    steps:[
      ["use.commit use.beginTarget traits.guardTarget vm.rule","target","range chooseCard chooseSeat","commit 仅在多目标且有 h207 或 msgs-4084-classic 时生成 chosen，普通实验桌不生成。逐个枚举持有者与费用，按支付后距离与攻击范围计算 redirect。无合法组合则不暂停。"],
      ["traits.guardTarget","logSkill discard target","redirect discard continue","改向时先以同疾者名义播报，原目标弃牌，再以新目标进入 target。保留时原目标重入，两条路径都设 guarded 避免再问。"],
    ],
  },
];
