// These callbacks require an explicit H108 trial binding. They are never counted
// as five-seat product routes or as scheduled windows of the ordinary host.
export const isolated = [
  {
    id:"msgs-3931-classic/sk-3935", name:"血卫", trigger:"试验调用方在自己的准备阶段登记，匹配首次待应用伤害时替换",
    guard:"A 组傅肜有效，准备事件、座位和新序号吻合。保护在自己下个回合前有效，跨回合历史缺失时拒绝。",
    cost:"可不登记，命中保护后由自己承受等量伤害。", target:"一名其他存活者。反击指向原伤害来源。",
    read:"g.events g.sequence g.stack t.number d.target d.damage d.nature d.source", write:"g.h108a g.stack p.hp",
    steps:[
      ["h108a.bindA h108a.prepare h108a.xuewei","-","chooseSeat private record","登记目标、回合和序号，空答也推进游标并清保护。"],
      ["h108a.current h108a.hit h108a.weiDamage","applyDamage damage","prevent redirect damage expire","仅消费栈顶匹配正伤，先撤原帧并清保护。重建等量同属性、允许传播的伤害，原来源对傅肜先结，若替换时来源存活则在该链之后由傅肜反击来源。"],
    ],
  },
  {
    id:"msgs-3931-classic/sk-3939", name:"烈斥", trigger:"试验中傅肜濒死，求桃中有可归属来源",
    guard:"本人处于 dying，最新事件、濒死 trace、救援栈帧与序号和来源都吻合，来源存活。",
    cost:"由伤害来源选一张能自弃的手牌或装备。", target:"该来源。",
    read:"g.events g.trace g.stack g.sequence p.life p.hand p.equipment", write:"p.hand p.equipment g.discardPile",
    steps:[
      ["h108a.active h108a.liechi payment.payment","rescue payment","dying check chooseCard discard","校验传入的回答座位、实体归属和 canTake，发布技能后同步支付一张。接口本身不增加重复调用标记。"],
    ],
  },
  {
    id:"msgs-3899-classic/sk-3902", name:"天算", trigger:"试验出牌窗口每轮一次，赋签后在支付前及受伤前查询",
    guard:"A 组周群有效，无当前有效签。外部传入含五类且仅含这五类的签池，重复数由输入决定。",
    cost:"可私加一签。抽取后不可重抽。", target:"任一存活者，含自己，效果维持到周群下个回合前。",
    read:"t.round t.number g.prompt g.events g.sequence g.stack p.hand p.equipment p.delays", write:"g.h108a g.rng p.hand p.equipment p.delays g.stack p.hp",
    steps:[
      ["h108a.tiansuan h108a.assignLot","-","private random chooseSeat record","从含可选额外签的数组随机取下标，记轮次、签面和序号。按同一待办指定座位，没有定义固定权重。"],
      ["h108a.lotChoices permissions.canTake h108a.takeLot","-","private take random gain","按 @canGain 过滤。上上签可看手牌并明取手牌、装备或判定牌，上签可盲取手牌或明取装备。自签排除手牌。无候选或其他签直接完成，有候选须取一张，手牌事件隐藏实体。"],
      ["h108a.lotOf h108a.lotAllows h108a.lotDamage damage.damage","applyDamage","suppress prevent damageValue draw","下下签禁最终牌名桃和酒。待伤害命中则撤帧，上上签防止，上签改 1 且实际受 1 点后未死摸 1，中签改 1 点火焰，下签与下下签原值加 1。调整后同步执行伤害。"],
    ],
  },
  {
    id:"msgs-3486-classic/sk-3487", name:"破降", trigger:"B 组试验自己的未跳过出牌阶段，每回合一次",
    guard:"傅佥有效，无压制或待办，当前无提示或为自己出牌提示，绝勇队列中的牌全部仍附着。没有附牌也可发动。",
    cost:"给一名他人一张可赠牌，最终失去 1 点体力。空选择取消且不占次数。", target:"一名其他存活者，摸牌及清附牌作用于自己。",
    read:"g.h108b g.sequence p.fields p.hand p.equipment t.number", write:"g.h108b p.hand p.equipment p.fields g.discardPile p.hp g.prompt",
    steps:[
      ["h108b.ready h108b.breakB","resume loseHp","give draw discard loseHp","若有出牌提示先清提示并压 resume。记已用，赠牌，摸 3，记录新增手牌，弃绝勇队列的全部附牌并清队列，再同步失去 1 点体力。"],
      ["h108b.exemptB","-","limit expire","仅本回合为自己返回新摸且当前仍在手中的实体，供试验调用方计算豁免。"],
    ],
  },
  {
    id:"msgs-3486-classic/sk-3488", name:"绝勇", trigger:"训练试验中成为唯一目标时，自己的结束阶段按序重放",
    guard:"仅 training，ready 对绝勇豁免 pressure。截获时附牌队列长度小于当前体力。栈顶成为目标时，对应单目标原实体在处理区且有 settle，非转化、无材料数组、非桃酒、非当前重放牌。",
    cost:"不额外支付，重放由自己附牌供费。", target:"原牌以傅佥为唯一目标。",
    read:"g.stack g.resolving p.hp p.fields g.h108b t.number", write:"g.stack g.h108b g.resolving p.fields g.discardPile",
    steps:[
      ["h108b.ready h108b.captureB","time target settle","cancel pile record","剔除该实体的 target 和除使用结算结束后之外的 time。发布取消，从处理区移至附牌，记录实体和原使用者。"],
      ["h108b.replayB use.commit","-","play continue discard","未跳过结束阶段，外部每次在相同栈深再调用一次。按先进先出取牌，原使用者死亡则弃掉，否则由其再对傅佥用牌，傅佥付附牌，不压 resume 且不计杀次数。队列为空再调时清 replay。"],
    ],
  },
  {
    id:"msgs-3562-classic/sk-3563", name:"知命", trigger:"试验准备阶段入口及弃牌阶段离开时各一次",
    guard:"B 组谯周有效。弃牌出口以 end 的 phase 或 skip 确认，弃牌本身不能跳过。",
    cost:"触发即摸 1，可再选一张自己的手牌或装备置顶或不置顶。", target:"自己和摸牌堆顶。",
    read:"g.events g.sequence t.number t.skipped p.hand p.equipment", write:"g.h108b p.hand p.equipment g.drawPile",
    steps:[
      ["h108b.fateB h108b.phase h108b.ask","-","listen draw record","按 start 与 exit 两键分别去重。摸后有牌建立 top 私有待办，结束阶段无牌则直接登记 afterTop。"],
      ["h108b.choicesB h108b.answerB","-","private chooseCard reorder continue","按座位、阶段、深度、时序核验。一张牌从原区域回顶或拒绝，结束阶段两种答案都留下星卜可核验序号。"],
    ],
  },
  {
    id:"msgs-3562-classic/sk-3564", name:"星卜", trigger:"试验自己的结束阶段及受签者此后的首个匹配回合",
    guard:"B 组谯周有效，结束未跳过，阶段事件或知命完成序号匹配。弃牌未跳过且未扣留知命时，须先处理其 exit。",
    cost:"首问可拒绝，仍记本回合已问。揭满三张后可不赋予。", target:"一名其他存活者。",
    read:"g.events g.sequence t.number t.phase t.skipped g.drawPile", write:"g.h108b g.resolving g.discardPile t.skipped p.hand",
    steps:[
      ["h108b.starB h108b.answerB","-","reserve reveal chooseSeat count","同意后取顶至多三张，全部展示后依次结算。满三张才可记受签者、红牌数与回合。"],
      ["h108b.omenB h108b.answerB","-","discard skip draw","受签者后续准备入口即绑定本回合，跳过准备也登记。红数 0 或 1 且准备未跳过、有手牌时弃 1 手牌。红数 2 跳过弃牌，红数 3 在正常摸牌入口另摸 2。"],
      ["h108b.slashLimitB","-","quota expire","该回合未跳过的出牌阶段，三红杀上限加一，两红减一，下限零。其他情形不改。"],
    ],
  },
  {
    id:"msgs-2213-classic/sk-2240", name:"仁释", trigger:"试验应用杀伤害之前",
    guard:"C 组胡金定有效，已受伤，待处理为非传导的正值杀伤害。",
    cost:"减 1 体力上限。", target:"自己和本次杀的材料。",
    read:"d.slash d.propagated d.damage d.card d.materials p.hp p.maxHp g.resolving", write:"g.resolving p.hand p.maxHp p.hp",
    steps:[
      ["h108c.preventSlash damage.lose","damage loseMaxHp","prevent gain loseMaxHp","按 materials 或单张 card 取得所有仍在处理区的实体，再同步减上限。返回 true 表示调用方需消费原伤害，即使无剩余材料也防止。"],
    ],
  },
  {
    id:"msgs-2213-classic/sk-2241", name:"武缘", trigger:"试验自己出牌阶段的 play 提示",
    guard:"胡金定有效、匹配私有快照，本回合无武缘标记，手牌中有可赠的对人杀。",
    cost:"交给对方一张杀。", target:"一名其他存活者。",
    read:"g.h108c g.prompt t.flags p.hand g.scenario", write:"t.flags p.hand p.hp",
    steps:[
      ["h108c.restoreC h108c.giftSlash zones.detach movement.receive damage.heal","-","give mark heal draw","确认后记武缘，直接 detach 后 receive，不排 gift。自己回复 1，对方摸 1。红牌再让对方回复 1，非普通属性再令其摸 1。红色属性杀两项叠加。"],
    ],
  },
  {
    id:"msgs-2213-classic/sk-2242", name:"怀子", trigger:"试验手牌限额查询",
    guard:"C 组胡金定有效，查询者为绑定座。", cost:"无。", target:"自己。",
    read:"g.h108c p.maxHp p.hand", write:"-",
    steps:[
      ["h108c.gate h108c.handLimit","-","limit","直接返回体力上限为 limit，全部手牌副本为 counted。未接入普通身份局 discardOptions。"],
    ],
  },
  {
    id:"msgs-2481-classic/sk-2482", name:"祈禳", trigger:"试验装备入区、使用标记牌及标记牌离手时",
    guard:"C 组诸葛果有效，最后一条入自己装备区的移动实体仍装备，revision、索引和实体组合未询问。",
    cost:"可拒绝，拒绝或无匹配牌也消耗这次询问。", target:"自己取得的锦囊及它的合法目标。",
    read:"g.transfers g.revision g.events g.drawPile g.h108c p.equipment", write:"g.h108c g.drawPile g.resolving p.hand",
    steps:[
      ["h108c.pray h108c.trick","-","decide search gain record","从当前摸牌堆顶找第一张锦囊或延时。越过的牌经处理区恢复原序，命中实体入手并标记，不重洗。"],
      ["h108c.prayerPlays rules.legalActions","-","range play","仅查询副本移除标记牌 delay 或 remove 的距离，保留该实体未转化的合法 play。"],
      ["h108c.prayerLoss","-","expire draw","调用方每次离手核对移动并去标记。只有移往处理区且最新事件是自己正常使用该牌、无 as 时再摸 1。"],
    ],
  },
  {
    id:"msgs-2481-classic/sk-2483", name:"羽化", trigger:"试验限额查询及自己未跳过的结束阶段入口",
    guard:"C 组诸葛果有效。观牌要求总手牌数大于当前体力，摸牌堆至少有 N 张，N 为手牌类别数，延时并入锦囊。",
    cost:"提交完整、无缺漏的两端顺序。", target:"自己及摸牌堆两端。",
    read:"g.h108c p.hp p.hand g.events t.skipped g.drawPile", write:"g.drawPile g.transfers",
    steps:[
      ["h108c.handLimit h108c.featherView","-","limit count private","限额取当前体力，只有基本手牌计入。观牌门槛看全部手牌数，私下查看顶 N 张。"],
      ["h108c.feather h108c.restoreC","-","reorder check","比对可信快照与全体实体。顶、底列表均按各自下次取牌顺序排列，经处理区逆序放回相应端。"],
    ],
  },
];
