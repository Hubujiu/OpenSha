export const cohort = [
  {
    id:"msgs-4367-classic/sk-4369", name:"行图", trigger:"杀、酒次数查询，及成功使用牌或打出无懈可击后",
    guard:"身份局裴秀技能有效，前次点数 P 与本次单张实体材料点数 N 都在 1 到 13 才可比较。场景不允许 @rank。",
    cost:"强制，无支付。图鉴对照列出每回合最多摸 2 张，固定修订待核。主线未设此上限。", target:"自己的使用次数、摸牌与额外酒加成。",
    read:"g.atlasRank g.events t.seat t.attacks t.drank t.atlasWine u.materials u.rescuing g.scenario g.rules", write:"g.atlasRank t.attacks t.atlasWine u.atlasDrink u.bonus p.hand",
    steps:[
      ["cards.checkScenario msgs-4367.scale msgs-4367.atlasFree rules.slashBudget rules.targets intent.atlasMultiple intent.quota","-","quota check","N 是 P 的倍数时，杀可突破次数，已饮酒也可再用酒。若监听 @cardUsable，杀的额度以 65535 为初值交查询裁定。只读预检不推进记录。"],
      ["use.commit usage.spend usage.nextUsage use.applyCard","apply","quota record damageValue expire","回合座提交计次的倍数杀走 unlimited，attacks 仍加 1。强制不计次的杀走 forced。非救援的倍数酒仅在已饮酒时置 atlasDrink，生效后累加 atlasWine。回合座下次提交 limited 攻击时将其并入 bonus 后清零，含不计次攻击。"],
      ["use.commit responses.answer msgs-4367.recordAtlas msgs-4367.atlasUse","draw","record draw","核验本人最新 play（含回合外使用及救援）或无懈 respond。按倍数、约数或相等公布分支，无需实际突破次数。P 是 N 的倍数时每次安排摸 1，相等时两项皆得。单材料更新前值，跨回合保留，无点数重置为 0。一般打出、预览与重铸不推进。"],
    ],
  },
  {
    id:"msgs-4367-classic/sk-4368", name:"爵制", trigger:"自己出牌阶段主动，可重复",
    guard:"有效裴秀，至少两张能自弃且通过适用 @canPay、@discardable 的手牌或装备。",
    cost:"整组弃掉至少两张不同牌，确认前可取消。", target:"从当前摸牌堆为自己检索牌。",
    read:"p.hand p.equipment g.rules g.sequence g.drawPile", write:"p.hand p.equipment g.discardPile g.drawPile g.rng g.transfers",
    steps:[
      ["rules.activeSkills msgs-4367.grantReady msgs-4367.grantCards msgs-4367.grantMenu","selectSkill","private chooseCard","逐张扩展选择，满两张出现确认项，仍可追加。"],
      ["msgs-4367.commitGrant msgs-4367.resolveGrant payment.payment","grantCommit payment","pay count discard","复核技能与精确实体集合，先按 printed 记点数和，再同步弃置。"],
      ["msgs-4367.gainRank pile-search.gainMatching","-","search random gain","目标点数为总和模 13，余 0 取 13。等概率抽取一张匹配牌入手，恢复越过的牌序，无命中不重洗、不返还费用。"],
    ],
  },
  {
    id:"msgs-4743-classic/sk-4744", name:"筑舰", trigger:"自己出牌阶段主动，阶段一次",
    guard:"有效王濬，至少两名存活角色装备区非空，本阶段未用本键。",
    cost:"可取消，选择达到下限后可确认。", target:"至少两名不同的有装备存活者，可含自己。",
    read:"t.flags p.equipment p.life t.phase g.sequence", write:"t.flags p.hand g.stack",
    steps:[
      ["rules.activeSkills msgs-4743.fleetActions msgs-4743.fleetMenu","selectSkill","chooseSeat check","按装备区筛选，逐一追加目标，确认前不消耗次数。"],
      ["msgs-4743.commitFleet msgs-4743.resolveFleet game.enter","fleetCommit draw","mark draw","提交时复核回合、阶段、资格和去重名单，按从自己起的座序各摸 1。记录技能键，下一次进入出牌阶段清除此键。"],
    ],
  },
  {
    id:"msgs-4743-classic/sk-4745", name:"断索", trigger:"自己出牌阶段主动，阶段一次，独立于筑舰",
    guard:"有效王濬，至少一名存活者处于连环，本阶段未用本键。",
    cost:"无额外支付，确认前可取消。", target:"一名或多名不同的连环角色，可含自己。",
    read:"p.linked p.faceDown p.life t.flags t.phase", write:"t.flags p.linked p.faceDown p.hp g.stack",
    steps:[
      ["msgs-4743.fleetActions msgs-4743.fleetMenu msgs-4743.commitFleet","selectSkill fleetCommit","chooseSeat mark","仅列出已横置者。确认时检验整个名单并按当前座序排序。"],
      ["msgs-4743.resolveFleet status.statusChange","damage","link flip damage","逆序压入来自王濬的逐人 1 点火焰伤害，spread 为 true。第一击执行前已对全部目标解除连环并将其中背面者翻正，逐项发事件。"],
    ],
  },
  {
    id:"msgs-1541-classic/sk-1539", name:"马术", rules:[31539], trigger:"规则包的有向距离查询 @distance",
    guard:"精确的马岱版本装入 cohortMaPack，actor 为 owner。",
    cost:"常驻无消耗。", target:"自己到其他角色的距离。",
    read:"g.rules p.general p.equipment p.life", write:"-",
    steps:[
      ["cards.cohortMaPack h110-cohort-binding.cohortRiding rules.distances core.distanceQuery","-","distance","规则 31539 将出向距离加 −1 并夹取，后续潜袭用结算当下的实际距离。"],
    ],
  },
  {
    id:"msgs-1541-classic/sk-1540", name:"潜袭", trigger:"首次未标 ambushChecked 的 applyDamage，伤害应用前",
    guard:"有效马岱对存活他人造成正值、非传导的杀伤害，距离恰为 1，有对应 card 和使用结算结束后的 time 见证，存在可判牌。",
    cost:"可不用。发动后进行自己的判定。", target:"该杀的当前受伤者。",
    read:"d.source d.target d.card d.slash d.propagated d.damage g.stack g.drawPile g.discardPile", write:"g.stack g.resolving p.maxHp p.hp",
    steps:[
      ["effects.resolveEffect h110-cohort.ambushEligible h110-cohort.offerAmbush","applyDamage cohortAmbush","distance check decide","放弃时携 ambushChecked 回到原伤害。接受后重核攻击来源、距离与栈内用牌凭据。"],
      ["h110-cohort.resolveAmbush judge.startJudge judge.judgeResult h110-cohort.finishAmbush","judgeStart judgeResult loseMaxHp applyDamage","judge prevent loseMaxHp continue","判定保留原 hit。最终按马岱视角非红桃则整次伤害替换为目标减 1 上限，红桃或无判定牌则携检查标记续原伤害。"],
    ],
  },
  {
    id:"msgs-3345-classic/sk-3346", name:"奔袭", trigger:"自己整个回合的实际用牌、距离查询、杀目标数及防具检查",
    guard:"有效吴懿，本人是回合座。计数须最新事件与实际提交匹配，额外效果要求到其他每个未死亡座距离都为 1。",
    cost:"强制累计，无额外消耗。", target:"自己的出向距离、杀与其他目标的防具。",
    read:"t.seat t.flags p.equipment p.life g.events", write:"t.flags a.ignoreArmor",
    steps:[
      ["use.commit responses.answer h110-cohort.recordBenxi h110-cohort.recordBenxiCounter game.enter","-","record count expire","每次 play 或真实 counter 中无懈的 respond 追加一次标记。普通响应不计，进入出牌阶段保留计数，换回合清。"],
      ["rules.distances h110-cohort.benxiCount rules.targetLimit h110-cohort.benxiClose","-","distance target","距离按次数减至最小 1。选杀目标时按支付后的装备测距，全近则基础目标上限加一，至多三人。"],
      ["h110-cohort.benxiArmor use.validateTarget use.applyCard damage.damage","validate apply attack","armor","按结算时全近条件动态绕过他人防具，包括目标免疫、攻击 ignoreArmor 和伤害修正检查。"],
    ],
  },
  {
    id:"msgs-3439-classic/sk-3440", name:"慷忾", trigger:"每个杀目标成为目标后，时点 5",
    guard:"匹配曹昂场景、版本与 revision，本人存活且未失效，目标存活且不同于使用者，是自己或与自己距离至多 1。",
    cost:"可不发动。护助他人时摸后有可赠牌就必须交一张。", target:"当前杀目标，包括曹昂本人。",
    read:"u.target u.actor p.life p.equipment p.hand p.disabled t.lockedHand g.rules", write:"p.hand p.equipment g.stack g.resolving",
    steps:[
      ["effects.resolveEffect caoang.offerKangKai caoang.canKangKai caoang.caoAngStep","time caoAng.accept draw","distance decide draw","重核后自己先摸 1。目标为自己则到此结束。"],
      ["caoang.caoAngStep caoang.gifts","caoAng.give caoAng.transfer gift caoAng.reveal","chooseCard give reveal","目标是他人时重算可赠手牌或装备，交给对方。交付后实体仍在其手牌才公开。"],
      ["caoang.canEquip caoang.caoAngStep use.commit","caoAng.equip launch","equip option play","若为可用装备且手未锁、栏未废、已有装备可替换，询问受赠者。接受时再次验证并 launch 使用该实体。"],
    ],
  },
  {
    id:"msgs-2938-classic/sk-2971", name:"忠勇", trigger:"自己出牌阶段杀被最终实体闪抵消，miss 已入栈而闪尚未结算",
    guard:"有效周仓。防御者本人从手牌支付未转化的单张闪，剩余需求为 1，杀闪均在处理区，响应、移动、用牌及 miss 凭据相符。",
    cost:"可放弃交闪，交给他人后追杀仍可放弃，追杀自付手牌。", target:"除原防御者外任一存活者，可选自己。追杀对象为受赠者。",
    read:"t.phase g.events g.resolving g.transfers g.stack a.needed p.hand p.life", write:"g.resolving p.hand g.stack",
    steps:[
      ["responses.resolveReply zhou-classic.offerZhouClassic zhou-classic.valid","resolveReply miss settle","check chooseSeat","先保留闪的 settle 再询问。放弃走原收束。"],
      ["zhou-classic.resolveZhouClassic","zhouClassic","gain give","重验收据，将闪从处理区直接移入受赠者手牌，自己收牌时结束。"],
      ["zhou-classic.followups rules.responses use.commit","launch","range slash play","对其他受赠者按 borrow 响应枚举未转化实体手牌杀，复核空城、使用许可和支付后的距离。可另行 launch 一张，不消耗主动杀次数。"],
    ],
  },
  {
    id:"msgs-1990-classic/sk-1991", name:"据守", trigger:"自己结束阶段主体的 pilotPhase",
    guard:"曹仁版本、技能及身份局主人校验通过，仍处于结束阶段。",
    cost:"可不发动。发动后需翻面。", target:"自己。",
    read:"p.general p.life t.phase p.faceDown", write:"p.hand p.faceDown g.stack",
    steps:[
      ["game.phaseBody pilot-windows.pilotPhase pilot-windows.pilotStep","phaseBody pilot.jushou draw","decide announce draw","同意后重验并记录技能，先摸三张牌，摸牌引起的后续先于翻面。"],
      ["pilot-windows.pilotStep status.statusChange","pilot.jushouFlip","flip","再次核对主人及阶段，按 jushou 状态转换翻面，发出翻面后的实际朝向。"],
    ],
  },
];
