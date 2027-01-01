# 技能与底层能力库存

> 由 `node tools/ability-inventory/index.mjs --write` 生成。完整逐技能、逐 Effect、声明位置、生产位置与分派引用位于同目录的 `ability-inventory.json`。

本报告覆盖整个历史安装目录。为兼容既有工具，JSON 中的 products 及 product 前缀字段保留原义。实际可玩版本见[武将准入表](../roster.md)。

## 可重跑核验

```sh
npm ci --prefix tools/ability-inventory --ignore-scripts
node tools/ability-inventory/index.mjs --check
node --test tools/ability-inventory/index.test.mjs
```

`--check` 重新解析实际 TypeScript 图并比较快照，任何来源、类型、映射或未解析项变化均需重新生成并审阅。不会执行仓库模块或使用正则替代类型求解。

## 当前库存

| 项目 | 数量 |
| --- | ---: |
| 运行时/内容源文件 | 325 |
| Effect kind | 149 |
| Effect 结构形态（按 kind 分组后） | 312 |
| 统一原子目录 | 298 |
| 安装目录武将版本 | 79 |
| 安装目录初始技能槽位 | 133 |
| 已声明 DSL / 混合 / 原生技能 | 133 / 0 / 0 |
| 训练武将 / 其中 probes | 93 / 60 |
| probes 精确绑定键 | 126 |
| 训练初始技能槽位 | 178 |
| 衍生授予边 / 唯一衍生键 | 15 / 15 |
| 原生查询中的未分类候选值（不计为技能） | 0 |
| 已知运行时技能键合计 | 278 |
| 具备实际调度分支和类型化生产位置的 Effect | 149 |
| 由单一结构的生产点定位 / 由工厂调用参数定位的结构 | 240 / 72 |
| 含已安装规则 / 返回值查询 / 已定位回调的技能键 | 139 / 43 / 4 |
| 未定位类型化分派引用的 Effect | 0 |
| 没有静态可达 Effect 构造的技能键 | 33 |
| 含原生宿主调用证据的技能键 | 139 |
| 含状态/容器修改候选的技能键 | 107 |
| 有未解析映射事项 / 未定位可执行入口 | 0 / 0 |

技能槽位、精确绑定键、同名技能和武将版本是不同计数单位，不能相加。训练内容不是产品选将池。原生 has(p, e.name) 一类查询参数的联合类型可能同时含“发动”“补牌”等内部步骤名；这些值列为未分类候选，不冒充新增技能。

## 动态授予的来源域

| 路径 | 来源条目 | 不同技能键 | 赋值或公开位置 |
| --- | ---: | ---: | ---: |
| mask | 33 | 49 | engine/abilities/masks.ts#L90, engine/abilities/masks.ts#L143 |
| loan | 76 | 112 | engine/abilities/loadout.ts#L77 |
| partner | 25 | 40 | engine/contest/opening.ts#L135 |
| talent | 1 | 14 | engine/contest/events.ts#L294 |

每个来源的可授予键、调用来源检查的位置、实际赋值或公开位置逐项保存在 JSON。保留所有动态位置，来源域的并集不授予跨武将借用权。

## 原子目录到原生后端

| 能力 | DSL 操作 | 直接降级到 Effect | 边界 |
| --- | --- | --- | --- |
| event.completeBatch | completeBatch | 由解释器控制或纯查询实现 | Bind the complete compulsory obligation at entry without treating the last payment as a new batch. |
| filter.oneDiscard | oneDiscard | 由解释器控制或纯查询实现 | Offer a return only for a complete single physical discard from the obligated seat. |
| limit.recipientCredit | recipientCredit | 由解释器控制或纯查询实现 | Consume the exact recipient credit on acceptance. A refusal and unrelated recipients retain their credit. |
| card.discardRefund | discardRefund | 由解释器控制或纯查询实现 | Return the very same paid card to its original seat before resolving any reward. |
| limit.reopenDebt | reopenDebt | 由解释器控制或纯查询实现 | Recompute the compulsory debt from the restored hand. A consumed credit cannot reopen another offer. |
| draw.rewardAfterReturn | rewardAfterReturn | 由解释器控制或纯查询实现 | Grant the declared owner reward after returning the paid card, excluding that card from the refill. |
| event.bindDamage | bindDamage | 由解释器控制或纯查询实现 | Issue one ordered ticket per real health debit, including nested self damage. |
| response.resumeReaction | resumeReaction | 由解释器控制或纯查询实现 | Only resume the newest ticket and preserve every suspended outer response. |
| choice.chooseReaction | chooseReaction | 由解释器控制或纯查询实现 | Offer the declared order, filtering unavailable branches before the explicit decline. |
| choice.blindHand | blindHand | 由解释器控制或纯查询实现 | Hide hand identities in the other participant’s options and sample one live card on payment. |
| card.discardReaction | discardReaction | 由解释器控制或纯查询实现 | Move one selected hand or equipment card, separating treasure cargo. |
| health.sourceDamage | sourceDamage | 由解释器控制或纯查询实现 | Charge the cited source or retain evidence for the same interrupted hit. |
| filter.paidColour | paidColour | 由解释器控制或纯查询实现 | Use the effective suit of the actual discarded card at its origin. |
| filter.guardHands | guardHands | 由解释器控制或纯查询实现 | Compare both hand counts at the resumed effect, including all intervening transfers. |
| limit.followOnce | followOnce | 由解释器控制或纯查询实现 | A follow-up never opens the first guard again on the same ticket. |
| phase.finishPlay | finishPlay | 由解释器控制或纯查询实现 | Commit a legal closing activation before running the ordinary end-of-play continuation. |
| cost.exchangePrice | exchangePrice | 由解释器控制或纯查询实现 | Pay the whole scoped inventory in order. Stored cargo travels separately and buys no extra draw. |
| filter.stockSupply | stockSupply | 由解释器控制或纯查询实现 | An equal exchange requires enough cards in the selected group without refilling the pile. |
| limit.spendLimit | spendLimit | 由解释器控制或纯查询实现 | A spent once-per-game activation cannot be used again. |
| choice.sampleStock | sampleStock | 由解释器控制或纯查询实现 | Advance the generator once per successful random choice in stable deck order. |
| card.extractStock | extractStock | 由解释器控制或纯查询实现 | Move exactly one selected card through processing to the intended seat. |
| card.restoreSkipped | restoreSkipped | 由解释器控制或纯查询实现 | Put skipped cards back before the next search, preserving their initial relative order. |
| limit.turnLimit | turnLimit | 由解释器控制或纯查询实现 | Increase the turn hand limit once per distinct acquired name, at the configured rate. |
| filter.otherGroups | otherGroups | 由解释器控制或纯查询实现 | Visit the configured groups in order, excluding the payment group and counting delayed tricks as tricks. |
| history.trackMaterials | trackMaterials | 由解释器控制或纯查询实现 | Discharge only actual use materials belonging to the owner of the original grant. |
| limit.repeatOnUse | repeatOnUse | 由解释器控制或纯查询实现 | Reopen at most once after a nonempty grant has been completely used. |
| history.discardOrigin | discardOrigin | 由解释器控制或纯查询实现 | Require the physical hand loss by the declared owner, family and color. |
| window.reserveDiscard | reserveDiscard | 由解释器控制或纯查询实现 | Reserve the discarded card by event sequence. Any later departure ends the opportunity. |
| schedule.deferDiscards | deferDiscards | 由解释器控制或纯查询实现 | Complete an obligatory discard batch before exposing the reserved cards in chronological order. |
| filter.availableDelay | availableDelay | 由解释器控制或纯查询实现 | Exclude the owner and a target already holding an equivalent delayed trick. |
| card.reclaimMaterial | reclaimMaterial | 由解释器控制或纯查询实现 | Move the exact discarded card through its owner’s hand as a synchronous payment. |
| use.delayConversion | delayConversion | 由解释器控制或纯查询实现 | Issue a conversion only for the selected physical cost and registered face. |
| target.trackPlacement | trackPlacement | 由解释器控制或纯查询实现 | Keep the selected seat through suspended resolution until the card leaves processing. |
| phase.judgeOpening | judgeOpening | 由解释器控制或纯查询实现 | Offer a delayed card payment before another seat resolves its judgments, at most once per turn. |
| filter.reachableDelays | reachableDelays | 由解释器控制或纯查询实现 | Require the target to be in attack range and expose only discardable delayed tricks. |
| cost.clearDelay | clearDelay | 由解释器控制或纯查询实现 | Pay the selected delayed card from the target’s judgment zone before a virtual attack. |
| history.trackDamage | trackDamage | 由解释器控制或纯查询实现 | Accumulate actual damage by the active source across nested decisions until the attack returns. |
| reward.rewardMiss | rewardMiss | 由解释器控制或纯查询实现 | Grant the owner a bounded draw only when the concluded attack window credited no damage. |
| history.recordFamily | recordFamily | 由解释器控制或纯查询实现 | Record uses and discards by printed family. Recasts and death settlements do not count. |
| filter.unusedFamily | unusedFamily | 由解释器控制或纯查询实现 | Only a family absent from this turn can be paid. |
| target.woundedSeat | woundedSeat | 由解释器控制或纯查询实现 | Check the wound, self permission and previous successful exclusions on the same turn. |
| judgment.openJudgment | openJudgment | 由解释器控制或纯查询实现 | Record a paid judgment without guessing its result before revealing a card. |
| judgment.replaceJudgment | replaceJudgment | 由解释器控制或纯查询实现 | A replacement changes the revealed card and keeps the price, program, owner and target. |
| query.finalColor | finalColor | 由解释器控制或纯查询实现 | Read the effective suit of the last card in processing for the judged seat. |
| reward.drawJudgment | drawJudgment | 由解释器控制或纯查询实现 | A passing color grants the programmed fixed or missing life amount to the judged seat. |
| limit.excludeSeat | excludeSeat | 由解释器控制或纯查询实现 | A successful judgment prevents reselecting that target until the next turn. |
| status.turnOnFailure | turnOnFailure | 由解释器控制或纯查询实现 | Turn the paying owner over on a failed color. |
| filter.orientationEvent | orientationEvent | 由解释器控制或纯查询实现 | Subscribe to selected changes and directions, excluding unrelated state transitions. |
| window.reserveStatus | reserveStatus | 由解释器控制或纯查询实现 | Issue one event-bound choice per eligible observer in seat order. |
| window.consumeStatus | consumeStatus | 由解释器控制或纯查询实现 | Resolve the chosen event once and preserve other observers and events. |
| reward.grantStatusDraw | grantStatusDraw | 由解释器控制或纯查询实现 | After consent, draw for the subject of the event. Declining grants no cards. |
| history.phaseScraps | phaseScraps | 由解释器控制或纯查询实现 | Record only ordered payments in the current discard phase. |
| filter.distinctSuits | distinctSuits | 由解释器控制或纯查询实现 | Require the declared minimum and distinct printed suits across all scraps. |
| target.unusedTarget | unusedTarget | 由解释器控制或纯查询实现 | After the first use in a play phase exclude every seat selected in this turn. |
| cost.discardFromHand | discardFromHand | 由解释器控制或纯查询实现 | Only the target may discard one permitted physical hand card. |
| limit.blockSuit | blockSuit | 由解释器控制或纯查询实现 | Prohibit uses containing a material with the paid suit until the end of this turn. |
| status.penalizeSuit | penalizeSuit | 由解释器控制或纯查询实现 | Turn over the owner and deduct target HP exactly on the printed suit trigger. |
| query.playableHand | playableHand | 由解释器控制或纯查询实现 | Extend the use limit only for a remaining hand card with a permitted play. |
| history.openMeter | openMeter | 由解释器控制或纯查询实现 | The initial value is chosen once from the entire closed interval. |
| history.issueTicket | issueTicket | 由解释器控制或纯查询实现 | Reserve only materials still resolving at the indexed health debit. |
| history.consumeTicket | consumeTicket | 由解释器控制或纯查询实现 | Close the exact victim and ticket pair once, preserving other entries. |
| zones.recoverMaterial | recoverMaterial | 由解释器控制或纯查询实现 | Take all and only the surviving physical materials in their original order. |
| choice.drawInterval | drawInterval | 由解释器控制或纯查询实现 | A zero draw is available only for an empty meter with recoverable materials. |
| history.debitMeter | debitMeter | 由解释器控制或纯查询实现 | A voluntary debit can never overdraw the active meter. |
| cost.priceSuits | priceSuits | 由解释器控制或纯查询实现 | Choose a set of present printed suits and pay every matching hand card. |
| choice.inspectSuit | inspectSuit | 由解释器控制或纯查询实现 | Reveal the target hand to the requester alone and discard one entire suit. |
| query.comparePaid | comparePaid | 由解释器控制或纯查询实现 | Deal the configured amount exactly when the target paid fewer cards. |
| history.creditMeter | creditMeter | 由解释器控制或纯查询实现 | Offer the configured gain only if it fits the active meter. |
| target.factionDelegate | factionDelegate | 由解释器控制或纯查询实现 | Offer only another living seat of the selected faction. |
| damage.redirectHit | redirectHit | 由解释器控制或纯查询实现 | Replace only the target, preserving the amount and original source. |
| history.roundLock | roundLock | 由解释器控制或纯查询实现 | Lock another delegation this round only after a transfer was accepted. |
| choice.phaseSubset | phaseSubset | 由解释器控制或纯查询实现 | Offer a nonempty ordered subset with a reachable first target and a feasible second target. |
| turn.skipUnion | skipUnion | 由解释器控制或纯查询实现 | Skip the union of all selected phase costs, never charging a phase twice. |
| status.overlapCost | overlapCost | 由解释器控制或纯查询实现 | Apply one turn-over cost for any overlap when that policy is selected. |
| target.nextOpponent | nextOpponent | 由解释器控制或纯查询实现 | Recheck live legal targets after each use, excluding the prior recipient when required. |
| use.orderedAttack | orderedAttack | 由解释器控制或纯查询实现 | Commit the chosen face and target with the reply policy of the current price. |
| history.turnDamage | turnDamage | 由解释器控制或纯查询实现 | Sum final damage dealt by the current owner on this turn after all replacements. |
| query.healthThreshold | healthThreshold | 由解释器控制或纯查询实现 | Compare actual damage with the configured multiple of current health. |
| status.restoreStatus | restoreStatus | 由解释器控制或纯查询实现 | Clear both linked and face-down flags on accepted settlement. |
| choice.visitSeats | visitSeats | 由解释器控制或纯查询实现 | Rotate the live seats at the chosen position, omit the owner and cap the visit count. |
| choice.revealOne | revealOne | 由解释器控制或纯查询实现 | Resolve the acting seat and exact hand identity before advancing the visit. |
| card.routeBySuit | routeBySuit | 由解释器控制或纯查询实现 | Give the revealed physical card to the owner or discard it using its printed suit. |
| history.exemptHeld | exemptHeld | 由解释器控制或纯查询实现 | Exempt only a continuously held card until it leaves the hand or the turn changes. |
| history.countExits | countExits | 由解释器控制或纯查询实现 | Count actual equipment departures to the configured cap before the next activation. |
| cost.discountPrice | discountPrice | 由解释器控制或纯查询实现 | Use a bounded, nonnegative price fixed before a draw and capped by available material. |
| choice.absentFamily | absentFamily | 由解释器控制或纯查询实现 | Evaluate each absence condition separately, including an empty payment. |
| target.distanceScope | distanceScope | 由解释器控制或纯查询实现 | Grant distance relief only within the paid phase and configured card families. |
| use.offerAttack | offerAttack | 由解释器控制或纯查询实现 | Offer a material-free attack on a legal seat without consuming the ordinary quota. |
| usage.reserveRound | reserveRound | 由解释器控制或纯查询实现 | Accept at most one activation per round and ignore only the declined event. |
| choice.excludeParticipants | excludeParticipants | 由解释器控制或纯查询实现 | Choose a living third seat different from both the owner and the patient. |
| card.completeSuits | completeSuits | 由解释器控制或纯查询实现 | Require the full payment and pairwise distinct effective suits. |
| use.rescueUse | rescueUse | 由解释器控制或纯查询实现 | Commit a material-free rescue only after checking the live response permission. |
| history.rememberFaces | rememberFaces | 由解释器控制或纯查询实现 | Append eligible effective names in play order up to the configured bound. |
| use.declareHand | declareHand | 由解释器控制或纯查询实现 | Revalidate a single hand card, effective name and chosen targets before a use. |
| history.replayPosition | replayPosition | 由解释器控制或纯查询实现 | Consume names only in original order, at most one position per use. |
| schedule.restoreDepth | restoreDepth | 由解释器控制或纯查询实现 | Resume the next declaration only after the previous use and nested effects have unwound. |
| choice.sealedMatrix | sealedMatrix | 由解释器控制或纯查询实现 | Seal the row until the other living seat has committed its reply. |
| damage.assignDamage | assignDamage | 由解释器控制或纯查询实现 | Route attributed or anonymous damage to the selected seat before the draw. |
| choice.blindSource | blindSource | 由解释器控制或纯查询实现 | Only public equipment and delayed cards carry physical identifiers. |
| card.returnLimit | returnLimit | 由解释器控制或纯查询实现 | After obtaining a card, bound the return payment by the current owned count. |
| phase.deferDraw | deferDraw | 由解释器控制或纯查询实现 | Skip the next draw of a specific seat once, retaining independent claims. |
| cards.conditionalFace | conditionalFace | 由解释器控制或纯查询实现 | Apply the mandatory face filter at the specified health before use or response. |
| event.singlePrinted | singlePrinted | 由解释器控制或纯查询实现 | Announce only the conversion of one printed card without virtual materials. |
| targets.bindTarget | bindTarget | 由解释器控制或纯查询实现 | Bind one scheduled target without mutating other targets or prior snapshots. |
| choice.sealPlan | sealPlan | 由解释器控制或纯查询实现 | The reply window reveals no committed attack choice to the defender. |
| choice.counterPlan | counterPlan | 由解释器控制或纯查询实现 | A matching defense blocks the reward, otherwise select the attacker’s branch. |
| limit.silenceSeat | silenceSeat | 由解释器控制或纯查询实现 | Suppress nonlocked skills of this seat until the turn changes. |
| response.denyEvade | denyEvade | 由解释器控制或纯查询实现 | Only the designated use and target lose the dodge window. |
| choice.opaqueTake | opaqueTake | 由解释器控制或纯查询实现 | Only one opaque choice represents any nonempty hidden hand. |
| history.recordSuit | recordSuit | 由解释器控制或纯查询实现 | Record a single effective suit at use or confirmation by another user. |
| cards.normalizeStrike | normalizeStrike | 由解释器控制或纯查询实现 | An active weaponless filter normalizes an elemental attack before payment. |
| cards.reserveReveal | reserveReveal | 由解释器控制或纯查询实现 | Reserve the full group before settlement to prevent repeats on reshuffle. |
| damage.matchBonus | matchBonus | 由解释器控制或纯查询实现 | Only matching revealed cards contribute to this target’s damage. |
| response.denySuit | denySuit | 由解释器控制或纯查询实现 | Compare the effective suit of exactly one material against the frozen set. |
| history.expireSuits | expireSuits | 由解释器控制或纯查询实现 | Clear a used record at settlement, preserving declined marks across turns. |
| history.bookmarkCard | bookmarkCard | 由解释器控制或纯查询实现 | A revealed card survives use as equipment, but a departure cannot be undone by reacquisition. |
| window.carryToPlay | carryToPlay | 由解释器控制或纯查询实现 | Resolve the bookmark only at the first play phase of the next own turn. |
| comparison.adjustRank | adjustRank | 由解释器控制或纯查询实现 | Cap the adjusted comparison rank and treat ties as a failed challenge. |
| cards.printedOffset | printedOffset | 由解释器控制或纯查询实现 | Use the printed rank for a strictly lower deck search after the take. |
| targets.scopeTarget | scopeTarget | 由解释器控制或纯查询实现 | Keep the self-only target restriction through suspended closing windows. |
| choice.slotQueue | slotQueue | 由解释器控制或纯查询实现 | Snapshot available slots in declaration order for the chosen living seat. |
| cards.installNext | installNext | 由解释器控制或纯查询实现 | Remove each visited slot once and recheck its availability at commit. |
| window.resumeQueue | resumeQueue | 由解释器控制或纯查询实现 | Insert the remaining equipment after the triggered windows and before the outer continuation. |
| distance.paidRadius | paidRadius | 由解释器控制或纯查询实现 | Reduce distance by the cards actually paid, retaining a floor of one. |
| usage.captureFirst | captureFirst | 由解释器控制或纯查询实现 | Bind the first basic or immediate trick use after payment. |
| choice.primaryVictim | primaryVictim | 由解释器控制或纯查询实现 | Keep a subordinate attached to its armed primary in the private menu. |
| targets.spendAim | spendAim | 由解释器控制或纯查询实现 | Selecting a primary removes all its victim alternatives and spends one slot. |
| cards.settleHit | settleHit | 由解释器控制或纯查询实现 | Issue a single draw reward after positive damage by the bound use. |
| events.actualRecovery | actualRecovery | 由解释器控制或纯查询实现 | Reserve only the positive recovery of the current play-phase seat. |
| history.trackRecipient | trackRecipient | 由解释器控制或纯查询实现 | Record a distinct beneficiary only for an actual draw on their branch. |
| filter.livingRecipient | livingRecipient | 由解释器控制或纯查询实现 | Test for a living wounded recipient at the exact prefix before growth. |
| health.raiseCap | raiseCap | 由解释器控制或纯查询实现 | Raise maximum health by the authorized amount once before healing. |
| skills.grantAndRevoke | grantAndRevoke | 由解释器控制或纯查询实现 | Remove the old key and grant the derived key on the same transition. |
| events.eachGearExit | eachGearExit | 由解释器控制或纯查询实现 | Count each equipment departure after the exact acquisition index, once. |
| conversion.materialSets | materialSets | 由解释器控制或纯查询实现 | Select distinct owned materials and require at least one of the stated family. |
| conversion.conversionTag | conversionTag | 由解释器控制或纯查询实现 | A declared conversion cannot be charged through an ordinary use of the same materials. |
| conversion.maskSecondary | maskSecondary | 由解释器控制或纯查询实现 | One virtual face is represented by the first card while secondary faces stay masked. |
| history.countPayment | countPayment | 由解释器控制或纯查询实现 | Each committed play or reply with the exact source increments its receipt ledger once. |
| filter.testProgress | testProgress | 由解释器控制或纯查询实现 | Check the count only on entering the required phase. |
| conversion.overridePrice | overridePrice | 由解释器控制或纯查询实现 | A recorded threshold substitutes the declared material count for later uses. |
| history.recordName | recordName | 由解释器控制或纯查询实现 | Associate one unused non-equipment card name with a private physical deposit. |
| use.cancelTargets | cancelTargets | 由解释器控制或纯查询实现 | Remove the target lifecycle of the matched use, including deferred targeting. |
| count.compareHands | compareHands | 由解释器控制或纯查询实现 | Compare live hand sizes and bound both the optional price and draw amount. |
| choice.inspectOptIn | inspectOptIn | 由解释器控制或纯查询实现 | Only explicit acceptance opens a private inspection for the declared viewer. |
| limit.suitException | suitException | 由解释器控制或纯查询实现 | Exclude matching physical hand cards only for the designated seat this turn. |
| zones.postAll | postAll | 由解释器控制或纯查询实现 | Move all and only matching owned cards into a single public deposit. |
| zones.claimOne | claimOne | 由解释器控制或纯查询实现 | A live damage source can take one remaining deposit on a qualifying hit. |
| zones.returnOnDeath | returnOnDeath | 由解释器控制或纯查询实现 | Return the remainder only for death of the holder and a valid owner. |
| filter.rankHands | rankHands | 由解释器控制或纯查询实现 | Compare the entire living set before applying the recipient filter. |
| history.alternate | alternate | 由解释器控制或纯查询实现 | One mode requires a fresh active use and the other requires a past gift. |
| damage.killCredit | killCredit | 由解释器控制或纯查询实现 | Only the marked hit can award a follow-up after a failed rescue. |
| history.watchPossession | watchPossession | 由解释器控制或纯查询实现 | Retain the first completed departure from all zones of the receiver. |
| history.firstSuit | firstSuit | 由解释器控制或纯查询实现 | Record exactly one previously unseen effective suit of a committed single-card use. |
| schedule.afterUse | afterUse | 由解释器控制或纯查询实现 | Release only the most recently suspended use, after its settlement. |
| choice.discardZone | discardZone | 由解释器控制或纯查询实现 | Show the owner actual hand cards and other players only public zones or one opaque choice. |
| history.linkSeat | linkSeat | 由解释器控制或纯查询实现 | A mandatory opening choice names one other living seat. |
| events.mirrorActual | mirrorActual | 由解释器控制或纯查询实现 | Copy an actual recovery or damage once per related event. |
| judgement.effectiveColor | effectiveColor | 由解释器控制或纯查询实现 | Resolve the final suit after replacements and select the corresponding branch. |
| count.linkedCount | linkedCount | 由解释器控制或纯查询实现 | Apply the override only when the target is the recorded seat. |
| filter.originalTargets | originalTargets | 由解释器控制或纯查询实现 | Test membership and the distinct count before individual cancellations. |
| use.cancelSelf | cancelSelf | 由解释器控制或纯查询实现 | Remove one matching target while retaining all earlier and later entries. |
| choice.familyChoice | familyChoice | 由解释器控制或纯查询实现 | Offer a closed category set only once per damage event. |
| limit.restrictHand | restrictHand | 由解释器控制或纯查询实现 | Reject blocked physical hand materials until the turn changes. |
| choice.rankSum | rankSum | 由解释器控制或纯查询实现 | Require a subset of the unreserved cards reaching the exact remaining sum. |
| deal.dealByCap | dealByCap | 由解释器控制或纯查询实现 | Draw at the initial deal using the actual role-adjusted maximum. |
| limit.limitByCap | limitByCap | 由解释器控制或纯查询实现 | Contribute the current maximum, independent of current health. |
| choice.singleAttack | singleAttack | 由解释器控制或纯查询实现 | Require one physical attack, including either elemental variant. |
| history.trackUse | trackUse | 由解释器控制或纯查询实现 | Reward only a printed use by the original recipient on departure from hand. |
| choice.blindOrGear | blindOrGear | 由解释器控制或纯查询实现 | Select by public equipment identity or a single blind hand option. |
| cost.giveExact | giveExact | 由解释器控制或纯查询实现 | Require distinct owned materials, capped at the available legal pool. |
| visibility.revealHand | revealHand | 由解释器控制或纯查询实现 | Publish exactly the hand of the registered owner before asking the other seat. |
| filter.absentNames | absentNames | 由解释器控制或纯查询实现 | Compare the complete batch against original card names and group elemental attacks. |
| cards.distinctRefill | distinctRefill | 由解释器控制或纯查询实现 | Refill up to the number of different donated names, floored at zero. |
| history.discardHistory | discardHistory | 由解释器控制或纯查询实现 | Only a discard by the active seat is remembered for its current turn. |
| use.mayUsePhysical | mayUsePhysical | 由解释器控制或纯查询实现 | Offer only the restored instance, with normal target and range gates. |
| cards.returnDiscard | returnDiscard | 由解释器控制或纯查询实现 | Return one card in both the discard pile and the current turn log. |
| trigger.afterEvade | afterEvade | 由解释器控制或纯查询实现 | Accept a single physical or trusted virtual evasion for its owner or the active seat. |
| cards.deposit | deposit | 由解释器控制或纯查询实现 | Move from one physical zone through the table into an attached pile. |
| cards.releaseField | releaseField | 由解释器控制或纯查询实现 | Detach a chosen attached card or the whole pile before the following effect. |
| quota.subtractAttack | subtractAttack | 由解释器控制或纯查询实现 | Subtract each live attack restriction once and saturate at zero. |
| cards.drawPer | drawPer | 由解释器控制或纯查询实现 | Multiply by the original count before moving cards or resolving the awarded draw. |
| quota.extraAttackPer | extraAttackPer | 由解释器控制或纯查询实现 | Count only release flags from the active program. |
| choice.upToPoints | upToPoints | 由解释器控制或纯查询实现 | Use the unresolved amount, distinct owned cards and an optional early finish. |
| limit.fieldLimit | fieldLimit | 由解释器控制或纯查询实现 | Add exactly the number of attached cards for an active limit modifier. |
| filter.fieldThreshold | fieldThreshold | 由解释器控制或纯查询实现 | Check the declared minimum pile, deaths and unspent source at preparation. |
| grant.grantAction | grantAction | 由解释器控制或纯查询实现 | Bind the action to its original source, lifetime and maximum health cost. |
| filter.ifMoreHand | ifMoreHand | 由解释器控制或纯查询实现 | Compare hand sizes only after drawing, including when targeting the owner. |
| history.targetsOther | targetsOther | 由解释器控制或纯查询实现 | Count a multi-target use once exactly when another seat was targeted. |
| cards.discardBoard | discardBoard | 由解释器控制或纯查询实现 | Require a live target and an actual equipment or delay after paying from attachments. |
| cards.swapEqual | swapEqual | 由解释器控制或纯查询实现 | Validate both disjoint sides of an equal exchange against the original two zones. |
| filter.canDuel | canDuel | 由解释器控制或纯查询实现 | Check duel eligibility after discard reactions and before the virtual use. |
| choice.forceOwned | forceOwned | 由解释器控制或纯查询实现 | A compulsory reply selects one physical hand or equipment card from its owner. |
| filter.replyAttack | replyAttack | 由解释器控制或纯查询实现 | Classify a discarded attack before testing the life comparison. |
| response.equipmentReply | equipmentReply | 由解释器控制或纯查询实现 | Record an exclusive draw or harm proposal for the paid end window, including nested equipment effects. |
| filter.noReply | noReply | 由解释器控制或纯查询实现 | An empty optional payment chooses the declared fallback. |
| filter.otherFamily | otherFamily | 由解释器控制或纯查询实现 | Block every family among the public cards, treating delayed tricks as tricks. |
| limit.usageFlag | usageFlag | flag | Charge a phase limit only on confirmation. |
| card.discardViewed | discardViewed | 由解释器控制或纯查询实现 | Discard one still available card from the inspected target hand. |
| distance.distanceOne | distanceOne | 由解释器控制或纯查询实现 | Bind the directed override to the active owner, target, and turn. |
| filter.hasDodge | hasDodge | 由解释器控制或纯查询实现 | Inspect the actual hand on resumption after life loss. |
| choice.inspectHand | inspectHand | 由解释器控制或纯查询实现 | Only the paying owner receives the live hand at the matching resume depth. |
| filter.postPriceHigher | postPriceHigher | 由解释器控制或纯查询实现 | Compare current life after any resulting equipment or recovery steps. |
| use.virtualUse | virtualUse | 由解释器控制或纯查询实现 | Enter the normal use pipeline with an empty material list and an existing display anchor. |
| status.turnTarget | turnTarget | 由解释器控制或纯查询实现 | Flip the responding seat only on the declared decline branch. |
| target.seatOrder | seatOrder | 由解释器控制或纯查询实现 | Only valid distinct selected seats participate, in clockwise order from the active seat. |
| status.release | release | 由解释器控制或纯查询实现 | Remove selected links before any of the queued damage effects. |
| status.faceUp | faceUp | 由解释器控制或纯查询实现 | Turn a selected face-down player upright without flipping an upright player. |
| card.searchRank | searchRank | 由解释器控制或纯查询实现 | Sum ranks of charged cards modulo the supplied bound, with zero as the bound. Search the current pile only. |
| choice.priceColor | priceColor | 由解释器控制或纯查询实现 | An existential color test over exactly the charged physical price, including equipment. |
| history.rememberRank | rememberRank | 由解释器控制或纯查询实现 | Only a committed use or counter advances history. No physical rank breaks the chain. |
| history.multiple | multiple | 由解释器控制或纯查询实现 | Apply count relief only for an owned, recorded rank and an exact positive multiple. |
| history.divisor | divisor | 由解释器控制或纯查询实现 | A divisor can also be a multiple. The two tests are independent. |
| card.returnEqual | returnEqual | 由解释器控制或纯查询实现 | A private return payment matches the incoming hand and real draws, including a short pile. |
| filter.targetRadius | targetRadius | 由解释器控制或纯查询实现 | Check each target separately against the observer's own distance after commitment. |
| card.giveOther | giveOther | 由解释器控制或纯查询实现 | Recompute eligible gifts after draw. A self target pays no gift and another recipient decides equipment use. |
| event.captureUse | captureUse | 由解释器控制或纯查询实现 | Bind responses to one pending use. A virtual response can prevent recovery but has no transferable card. |
| card.moveSet | moveSet | 由解释器控制或纯查询实现 | Move the still available physical materials once to the selected beneficiary. Expire the claim when a card leaves discard. |
| use.banGains | banGains | 由解释器控制或纯查询实现 | Only material received by the owner is ineligible for further uses this turn. |
| use.extra | extraUse | 由解释器控制或纯查询实现 | Add the selected branch's allowance to the phase quota. Other gates remain in force. |
| use.boostNext | boostNext | 由解释器控制或纯查询实现 | A single pending damage credit is consumed by the next matching use. |
| use.followAttack | followAttack | 由解释器控制或纯查询实现 | Only a held physical attack in range can follow a transfer. The forced use must pay that card and debit the correct mode. |
| range.credit | distanceCredit | 由解释器控制或纯查询实现 | Subtract a constant or current missing HP on an outward query. Cap the reduction at distance one. |
| damage.guard | hitGuard | 由解释器控制或纯查询实现 | Every subscribed fact must hold on the original hit. A judgement with no card leaves the hit unchanged. |
| choice.payOr | payOr | 由解释器控制或纯查询实现 | Offer a private exact price to the recipient or execute the alternative after authenticating the pending damage. |
| damage.adjust | adjustHit | 由解释器控制或纯查询实现 | Add only the declared increment to the pending hit before the next interception stage. |
| card.discardSlot | discardSlot | 由解释器控制或纯查询实现 | Only remove the current item in the declared slot after the required charge. Movement rules remain in force. |
| status.banMaterials | banMaterials | 由解释器控制或纯查询实现 | Scope a matching-colour use or response ban to one target for the current turn. Compare every actual material. |
| choice.record | recordChoice | 由解释器控制或纯查询实现 | The prompt binds an actual damage, discarded card or turn boundary. Revalidate actor and target on reply. |
| card.sampleOwned | sampleOwned | 由解释器控制或纯查询实现 | Randomly choose one physical card from the target's current eligible hand and gear. |
| use.heldEquipment | useEquipment | 由解释器控制或纯查询实现 | A newly held and revealed equipment card must pass ordinary use and replacement checks before commitment. |
| status.shield | shield | 由解释器控制或纯查询实现 | Credit one armor point to the selected seat with a matching status edit. |
| turn.schedule | schedule | 由解释器控制或纯查询实现 | Bind an order to the current closing boundary and a later closing of its recipient. Death expires it. |
| hand.match | matchHand | 由解释器控制或纯查询实现 | Recompute both hands at settlement. Draw only up to the cap. Discard only the true excess over the owner. |
| filter.afterCostRange | afterCostRange | 由解释器控制或纯查询实现 | Range is recomputed after removing the proposed price from equipment. |
| filter.higherHp | higherHp | 由解释器控制或纯查询实现 | Compare the current HP of the two participants before commitment. |
| filter.comparable | comparable | 由解释器控制或纯查询实现 | Both participants must have a legal hand card and an unused quota. |
| choice.compareRanks | compareRanks | 由解释器控制或纯查询实现 | The second seat sees only its own hand. Reveal both committed cards before applying the selected outcome. |
| choice.chooseInRange | chooseInRange | 由解释器控制或纯查询实现 | Re-evaluate the source seat's reach after both cards leave their hands. |
| relation.preventFrom | preventFrom | 由解释器控制或纯查询实现 | A source-specific prevention relation expires at the end of that source's next turn. |
| card.discardRandom | discardRandom | 由解释器控制或纯查询实现 | Sample once from the current discardable set and record the generator transition. |
| hand.drawDeficit | drawTo | 由解释器控制或纯查询实现 | After preceding payments settle, schedule a draw for the remaining gap to the smaller of the live hand goal and the printed limit. |
| guard.handBelow | ifHandBelow | eventCondition | Measure a living bound recipient's hand after earlier draw effects and their nested windows settle. |
| status.turnOver | turnOver | eventTurnOver | A closing choice binds the observed draws and orientation edit to its exact owner and reply. |
| choice.giveUpTo | giveUpTo | eventGifts | The owner selects one eligible physical card and another living seat. Each delivery consumes one unit. |
| history.count | countUse | 由解释器控制或纯查询实现 | Deduplicate by public event sequence or verify the count against the accepted command stream. |
| history.ordinal | onCount | 由解释器控制或纯查询实现 | The counter advances once before a shared use is copied to targets. |
| history.close | atClose | 由解释器控制或纯查询实现 | An optional play-closing action consumes its recorded threshold at most once. |
| use.deny | denyResponse | 由解释器控制或纯查询实现 | The committed use carries its response policy through target fan-out. |
| use.damage | addUseDamage | 由解释器控制或纯查询实现 | Adds a nonnegative increment to the shared use before damage prevention. |
| range.history | reduceDistance | 由解释器控制或纯查询实现 | Apply the turn-scoped distance credit after mounted distance and payment. |
| range.neighbors | allNear | 由解释器控制或纯查询实现 | Recompute distances for all other living seats after the proposed payment. |
| armor.bypass | ignoreArmor | 由解释器控制或纯查询实现 | Bypass applies only to another living target under the bound proximity guard. |
| target.additional | moreTargets | 由解释器控制或纯查询实现 | The expanded target budget is capped at three before the select-target query. |
| card.draw | draw | draw | Public hand and stock changes are exact. Shuffle order and resulting windows use the host ledgers. |
| health.recover | heal | heal | Exact accepted health deltas; rescue and reactions are separate windows. |
| health.damage | damage | damage | Damage modifiers, prevention, and source meaning require their own contracts. |
| health.lose | loseHp | loseHp | Direct HP loss is distinct from damage and does not invent damage triggers. |
| health.max | loseMaxHp | loseMaxHp | Only max-HP loss is expressible by this operation. |
| turn.extra | extraTurn | extraTurn | The existing host suppresses extra turns requested during an extra turn. |
| card.takeJudgement | takeJudgement | gain | Only the current resolved judgement card, while still in processing. |
| mark.write | mark | 由解释器控制或纯查询实现 | Owner-scoped Boolean mark with the current rule ID, reset by the host turn boundary. |
| mark.persist | retainMark | 由解释器控制或纯查询实现 | An explicit match-scoped rule retains its own Boolean mark per owner across turn boundaries, with ordered journal validation. |
| event.announce | announce | logSkill | Caption-only skill event; it does not grant a skill. |
| event.signal | signal | 由解释器控制或纯查询实现 | Closed signal namespace; active owner/rule keys cannot re-enter. |
| choice.request | ask | 由解释器控制或纯查询实现 | Binary owner choice; card selection and simultaneous hidden choices are not included. |
| rule.modify | modifier | 由解释器控制或纯查询实现 | Enumerated pure queries and validated edits; an unlimited quota is distinct from every finite bound, and an explicit upper bound still applies. |
| card.viewAs | viewAs | 由解释器控制或纯查询实现 | Only owned physical cards in declared zones. Payment, targeting and the actual response window are checked independently. |
| target.prohibit | prohibit | 由解释器控制或纯查询实现 | A veto cannot create a target. The payment projection determines remaining hand size. |
| target.range | unlimitedRange | 由解释器控制或纯查询实现 | Overrides the base distance check before explicit prohibitions. |
| response.count | responseCount | 由解释器控制或纯查询实现 | Maximum of applicable counts, followed by equipment and temporary modifiers. |
| health.bonus | recoveryBonus | 由解释器控制或纯查询实现 | Recovery bonus before the health cap, with no access to a concealed faction. |
| judgement.replace | retrial | 由解释器控制或纯查询实现 | The replacement and original cards are checked against separate zone receipts. |
| response.recruit | recruit | 由解释器控制或纯查询实现 | Eligible ordered providers only. Their replies still require valid payment and the active window. |
| turn.skipPhase | skipPhase | 由解释器控制或纯查询实现 | Permission from the installed query. The phase transition checks the edition, debt and selected branch. |
| choice.confirm | confirmAction | 由解释器控制或纯查询实现 | Opening and cancellation are private. The command stream reconstructs confirmation. |
| choice.cards | selectCards | 由解释器控制或纯查询实现 | The ordered subset is checked against the fresh eligible pool. |
| choice.targets | selectTargets | 由解释器控制或纯查询实现 | A bound on distinct seats with a host-provided candidate relation. |
| cost.discard | payCards | discard, payment | Complete ordered price from hand and equipment before reactions. |
| cost.give | giftCards | gift | Whole selected price to recipient hand. Later gain windows remain separate. |
| cost.store | store | store | Store a single card before any treasure transfer. In the reviewed game only the owner retaining the treasure spends the limit. |
| response.duel | duel | duel | Source and target are bound before entering the ordinary duel window. |
| history.threshold | progress | flag | The threshold branch runs only on the first crossing. |
| choice.suit | chooseSuit | 由解释器控制或纯查询实现 | Four alternatives offered to the declared participant. |
| card.sample | sampleHand | 由解释器控制或纯查询实现 | Membership in the sampled hand. RNG distribution is a separate obligation. |
| card.move | moveCard | 由解释器控制或纯查询实现 | An owned sample enters the destination hand with ordinary triggers. |
| card.reveal | revealCard | 由解释器控制或纯查询实现 | Reveals a held sample. Public event visibility is a host obligation. |
| card.compareSuit | differentSuit | 由解释器控制或纯查询实现 | Only a bound, valid suit can be compared after a choice. |
| choice.offer | choose | eventChoice | A participant chooses a bounded alternative. The host filters legal material and target candidates. |
| card.claim | claim | gain | Only physical cards still in the processing zone. |
| card.take | take | take | A public card or an opaque hand pick is rechecked on delivery. |
| card.arrangeTop | arrangeTop | stars | Every remaining card is placed once, on top or on the bottom. |
| judgement.resolve | judge | judgeStart | A declared suit branch runs after the replacement round. First claims precede settlement. |
| history.damageBonus | turnBonus | flag | Only marked, declared face classes have a bonus. Clearing turn flags removes the bonus. |
| card.distribute | distribute | distribute | Deal a bounded number to processing and grant one physical card per response. |
| flow.perPoint | nextPoint | 由解释器控制或纯查询实现 | Every additional iteration consumes exactly one remaining damage point. |
| flow.repeatJudgement | again | eventStart | A permitted continuation requires a judgement branch that claimed a material. Availability of the next judgement is a host obligation. |
| response.strike | resolveStrike | hit | Resume a bound attack either directly at hit or at the ordinary response window. |
| target.redirect | resumeUse | target | Resume one incoming use with the original or selected target. A new target requires a paid, reachable card-seat pair. |

上述对应来自 `engine/atomic/lower.ts` 、`engine/atomic/actions.ts` 与 `engine/atomic/events.ts` 的 AST 分支和类型化支付返回值。它只说明某个已检查 DSL 操作可以调用既有后端，所有 Effect 仍标记为 `legacy/native`。原子能力目录数量不代表这些原生实现已被通用契约取代。

## 安装技能到 Effect 的映射

| 武将版本 | 技能键 | 实现声明 | Effect / 宿主调用 / 修改候选数 |
| --- | --- | --- | ---: |
| 曹操 (msgs-458-classic) | 奸雄 | dsl | 3 / 0 / 0 |
| 曹操 (msgs-458-classic) | 护驾 | dsl | 0 / 0 / 0 |
| 司马懿 (msgs-1166-classic) | 反馈 | dsl | 2 / 0 / 0 |
| 司马懿 (msgs-1166-classic) | 鬼才 | dsl | 3 / 34 / 2 |
| 夏侯惇 (msgs-2017-classic) | 刚烈 | dsl | 6 / 0 / 0 |
| 张辽 (msgs-1931-classic) | 突袭 | dsl | 4 / 0 / 0 |
| 许褚 (msgs-679-classic) | 裸衣 | dsl | 4 / 0 / 0 |
| 郭嘉 (msgs-2047-classic) | 天妒 | dsl | 2 / 0 / 0 |
| 郭嘉 (msgs-2047-classic) | 遗计 | dsl | 3 / 0 / 0 |
| 甄姬 (msgs-2027-classic) | 倾国 | dsl | 0 / 0 / 0 |
| 甄姬 (msgs-2027-classic) | 洛神 | dsl | 5 / 0 / 0 |
| 刘备 (msgs-141-classic) | 仁德 | dsl | 3 / 0 / 0 |
| 刘备 (msgs-141-classic) | 激将 | dsl | 4 / 6 / 0 |
| 关羽 (msgs-228-classic) | 武圣 | dsl | 0 / 0 / 0 |
| 张飞 (msgs-351-classic) | 咆哮 | dsl | 0 / 0 / 0 |
| 诸葛亮 (msgs-359-classic) | 观星 | dsl | 6 / 5 / 1 |
| 诸葛亮 (msgs-359-classic) | 空城 | dsl | 0 / 0 / 0 |
| 赵云 (msgs-355-classic) | 龙胆 | dsl | 0 / 0 / 0 |
| 马超 (msgs-363-classic) | 马术 | dsl | 0 / 0 / 0 |
| 马超 (msgs-363-classic) | 铁骑 | dsl | 3 / 0 / 0 |
| 黄月英 (msgs-367-classic) | 集智 | dsl | 7 / 39 / 2 |
| 黄月英 (msgs-367-classic) | 奇才 | dsl | 0 / 0 / 0 |
| 孙权 (msgs-2122-classic) | 制衡 | dsl | 4 / 32 / 3 |
| 孙权 (msgs-2122-classic) | 救援 | dsl | 0 / 0 / 0 |
| 甘宁 (msgs-1016-classic) | 奇袭 | dsl | 0 / 0 / 0 |
| 吕蒙 (msgs-1932-classic) | 克己 | dsl | 0 / 0 / 0 |
| 黄盖 (msgs-1536-classic) | 苦肉 | dsl | 2 / 0 / 0 |
| 周瑜 (msgs-1416-classic) | 英姿 | dsl | 1 / 0 / 0 |
| 周瑜 (msgs-1416-classic) | 反间 | dsl | 1 / 0 / 0 |
| 大乔 (msgs-1379-classic) | 国色 | dsl | 0 / 0 / 0 |
| 大乔 (msgs-1379-classic) | 流离 | dsl | 5 / 0 / 0 |
| 陆逊 (msgs-561-classic) | 谦逊 | dsl | 0 / 0 / 0 |
| 陆逊 (msgs-561-classic) | 连营 | dsl | 2 / 0 / 0 |
| 孙尚香 (msgs-1602-classic) | 结姻 | dsl | 3 / 0 / 0 |
| 孙尚香 (msgs-1602-classic) | 枭姬 | dsl | 2 / 0 / 0 |
| 华佗 (msgs-2136-classic) | 急救 | dsl | 0 / 0 / 0 |
| 华佗 (msgs-2136-classic) | 青囊 | dsl | 3 / 0 / 0 |
| 吕布 (msgs-2078-classic) | 无双 | dsl | 0 / 0 / 0 |
| 貂蝉 (msgs-2086-classic) | 离间 | dsl | 3 / 0 / 0 |
| 貂蝉 (msgs-2086-classic) | 闭月 | dsl | 2 / 0 / 0 |
| 毛玠 (msgs-2828-classic) | msgs-2828-classic/sk-2829 | dsl | 3 / 0 / 0 |
| 糜竺 (msgs-2762-classic) | msgs-2762-classic/sk-2772 | dsl | 4 / 0 / 0 |
| 糜竺 (msgs-2762-classic) | msgs-2762-classic/sk-2773 | dsl | 1 / 0 / 0 |
| 马忠 (msgs-3986-classic) | msgs-3986-classic/sk-3987 | dsl | 3 / 0 / 0 |
| 界郭嘉 (msgs-2048-classic) | msgs-2048-classic/sk-3570 | dsl | 3 / 0 / 0 |
| 界郭嘉 (msgs-2048-classic) | msgs-2048-classic/sk-3572 | dsl | 5 / 0 / 0 |
| 界典韦 (msgs-1065-classic) | msgs-1065-classic/sk-4656 | dsl | 5 / 0 / 0 |
| 界荀彧 (msgs-2153-classic) | msgs-2153-classic/sk-4658 | dsl | 4 / 0 / 0 |
| 界荀彧 (msgs-2153-classic) | msgs-2153-classic/sk-4660 | dsl | 4 / 0 / 0 |
| 蒯越蒯良 (msgs-3101-classic) | msgs-3101-classic/sk-3102 | dsl | 2 / 0 / 0 |
| 蒯越蒯良 (msgs-3101-classic) | msgs-3101-classic/sk-3103 | dsl | 4 / 0 / 0 |
| SP孙尚香 (msgs-3004-classic) | msgs-3004-classic/sk-3641 | dsl | 2 / 0 / 0 |
| SP孙尚香 (msgs-3004-classic) | msgs-3004-classic/sk-3642 | dsl | 3 / 0 / 0 |
| 邓芝 (msgs-2797-classic) | msgs-2797-classic/sk-2833 | dsl | 2 / 0 / 0 |
| 邓芝 (msgs-2797-classic) | msgs-2797-classic/sk-2834 | dsl | 2 / 0 / 0 |
| 赵统赵广 (msgs-2468-classic) | msgs-2468-classic/sk-2469 | dsl | 1 / 11 / 2 |
| 赵统赵广 (msgs-2468-classic) | msgs-2468-classic/sk-2470 | dsl | 1 / 0 / 0 |
| 吴班 (msgs-13406-classic) | msgs-13406-classic/sk-13408 | dsl | 1 / 0 / 0 |
| 界吴懿 (msgs-12409-classic) | msgs-12409-classic/sk-12410 | dsl | 4 / 0 / 0 |
| 谋郭攸之 (msgs-17464-classic) | msgs-17464-classic/sk-17496 | dsl | 3 / 0 / 0 |
| 谋郭攸之 (msgs-17464-classic) | msgs-17464-classic/sk-17498 | dsl | 1 / 0 / 0 |
| 界周仓 (msgs-2973-classic) | msgs-2973-classic/sk-4835 | dsl | 1 / 0 / 0 |
| 羊祜 (msgs-3670-classic) | msgs-3670-classic/sk-3674 | dsl | 4 / 0 / 0 |
| 羊祜 (msgs-3670-classic) | msgs-3670-classic/sk-3676 | dsl | 1 / 0 / 0 |
| 李通 (msgs-3990-classic) | msgs-3990-classic/sk-3991 | dsl | 1 / 0 / 0 |
| 程昱 (msgs-3998-classic) | msgs-3998-classic/sk-3999 | dsl | 2 / 0 / 0 |
| 程昱 (msgs-3998-classic) | msgs-3998-classic/sk-4000 | dsl | 5 / 0 / 0 |
| 戏志才 (msgs-3956-classic) | msgs-3956-classic/sk-3962 | dsl | 3 / 0 / 0 |
| 戏志才 (msgs-3956-classic) | msgs-3956-classic/sk-3963 | dsl | 1 / 0 / 0 |
| 戏志才 (msgs-3956-classic) | msgs-3956-classic/sk-3964 | dsl | 3 / 0 / 0 |
| 杨修 (msgs-4084-classic) | msgs-4084-classic/sk-4085 | dsl | 2 / 0 / 0 |
| 杨修 (msgs-4084-classic) | msgs-4084-classic/sk-4086 | dsl | 1 / 0 / 0 |
| 杜畿 (msgs-3776-classic) | msgs-3776-classic/sk-3777 | dsl | 2 / 0 / 0 |
| 杜畿 (msgs-3776-classic) | msgs-3776-classic/sk-3778 | dsl | 1 / 0 / 0 |
| 钟会 (msgs-263-classic) | msgs-263-classic/sk-264 | dsl | 2 / 0 / 0 |
| 钟会 (msgs-263-classic) | msgs-263-classic/sk-265 | dsl | 6 / 0 / 0 |
| 谋马超 (msgs-3521-classic) | msgs-3521-classic/sk-3522 | dsl | 0 / 0 / 0 |
| 谋马超 (msgs-3521-classic) | msgs-3521-classic/sk-3523 | dsl | 3 / 0 / 0 |
| 谋黄忠 (msgs-3525-classic) | msgs-3525-classic/sk-3527 | dsl | 1 / 0 / 0 |
| 司马朗 (msgs-3602-classic) | msgs-3602-classic/sk-3609 | dsl | 4 / 0 / 0 |
| 司马朗 (msgs-3602-classic) | msgs-3602-classic/sk-3610 | dsl | 5 / 0 / 0 |
| SP曹仁 (msgs-3833-classic) | msgs-3833-classic/sk-3845 | dsl | 3 / 0 / 0 |
| SP曹仁 (msgs-3833-classic) | msgs-3833-classic/sk-3848 | dsl | 2 / 0 / 0 |
| SP蔡文姬 (msgs-3807-classic) | msgs-3807-classic/sk-3808 | dsl | 4 / 0 / 0 |
| SP蔡文姬 (msgs-3807-classic) | msgs-3807-classic/sk-3809 | dsl | 1 / 0 / 0 |
| SP庞德 (msgs-2200-classic) | msgs-2200-classic/sk-2201 | dsl | 0 / 0 / 0 |
| SP庞德 (msgs-2200-classic) | msgs-2200-classic/sk-2202 | dsl | 3 / 0 / 0 |
| 界张嶷 (msgs-13237-classic) | msgs-13237-classic/sk-13244 | dsl | 6 / 0 / 0 |
| 界张嶷 (msgs-13237-classic) | msgs-13237-classic/sk-13241 | dsl | 1 / 0 / 0 |
| 裴秀 (msgs-4367-classic) | msgs-4367-classic/sk-4369 | dsl | 2 / 0 / 0 |
| 裴秀 (msgs-4367-classic) | msgs-4367-classic/sk-4368 | dsl | 3 / 0 / 0 |
| 王濬 (msgs-4743-classic) | msgs-4743-classic/sk-4744 | dsl | 2 / 0 / 0 |
| 王濬 (msgs-4743-classic) | msgs-4743-classic/sk-4745 | dsl | 2 / 0 / 0 |
| 马岱 (msgs-1541-classic) | msgs-1541-classic/sk-1539 | dsl | 0 / 0 / 0 |
| 马岱 (msgs-1541-classic) | msgs-1541-classic/sk-1540 | dsl | 3 / 0 / 0 |
| 吴懿 (msgs-3345-classic) | msgs-3345-classic/sk-3346 | dsl | 1 / 0 / 0 |
| 曹昂 (msgs-3439-classic) | msgs-3439-classic/sk-3440 | dsl | 3 / 0 / 0 |
| 周仓 (msgs-2938-classic) | msgs-2938-classic/sk-2971 | dsl | 1 / 0 / 0 |
| 谋夏侯惇 (msgs-13676-classic) | msgs-13676-classic/sk-13702 | dsl | 1 / 0 / 0 |
| 谋夏侯惇 (msgs-13676-classic) | msgs-13676-classic/sk-13704 | dsl | 2 / 0 / 0 |
| 谋曹操 (msgs-4647-classic) | msgs-4647-classic/sk-4644 | dsl | 2 / 0 / 0 |
| 谋曹操 (msgs-4647-classic) | msgs-4647-classic/sk-4645 | dsl | 4 / 0 / 0 |
| 谋曹操 (msgs-4647-classic) | msgs-4647-classic/sk-4646 | dsl | 1 / 0 / 0 |
| 曹仁 (msgs-1990-classic) | msgs-1990-classic/sk-1991 | dsl | 4 / 0 / 0 |
| 谋甄姬 (msgs-12405-classic) | msgs-12405-classic/sk-12406 | dsl | 1 / 0 / 0 |
| 谋甄姬 (msgs-12405-classic) | msgs-12405-classic/sk-12407 | dsl | 0 / 0 / 0 |
| 曹纯 (msgs-2475-classic) | msgs-2475-classic/sk-2476 | dsl | 4 / 0 / 0 |
| 郝昭 (msgs-2611-classic) | msgs-2611-classic/sk-2649 | dsl | 4 / 0 / 0 |
| 谋夏侯渊 (msgs-14396-classic) | msgs-14396-classic/sk-14402 | dsl | 1 / 0 / 0 |
| 谋夏侯渊 (msgs-14396-classic) | msgs-14396-classic/sk-14401 | dsl | 2 / 0 / 0 |
| 郭淮 (msgs-2846-classic) | msgs-2846-classic/sk-2847 | dsl | 2 / 0 / 0 |
| 曹真 (msgs-1642-classic) | msgs-1642-classic/sk-1664 | dsl | 1 / 0 / 0 |
| 满宠 (msgs-3300-classic) | msgs-3300-classic/sk-3301 | dsl | 5 / 0 / 0 |
| 满宠 (msgs-3300-classic) | msgs-3300-classic/sk-3302 | dsl | 2 / 0 / 0 |
| 曹休 (msgs-3170-classic) | msgs-3170-classic/sk-3173 | dsl | 1 / 0 / 0 |
| 曹休 (msgs-3170-classic) | msgs-3170-classic/sk-3174 | dsl | 3 / 0 / 0 |
| 势娄圭 (msgs-14393-classic) | msgs-14393-classic/sk-14394 | dsl | 1 / 0 / 0 |
| 势娄圭 (msgs-14393-classic) | msgs-14393-classic/sk-14395 | dsl | 3 / 0 / 0 |
| 韩浩史涣 (msgs-2731-classic) | msgs-2731-classic/sk-2746 | dsl | 1 / 0 / 0 |
| 韩浩史涣 (msgs-2731-classic) | msgs-2731-classic/sk-2747 | dsl | 2 / 0 / 0 |
| 孙资刘放 (msgs-1532-classic) | msgs-1532-classic/sk-1549 | dsl | 3 / 0 / 0 |
| 孙资刘放 (msgs-1532-classic) | msgs-1532-classic/sk-1550 | dsl | 2 / 0 / 0 |
| 陈群 (msgs-3338-classic) | msgs-3338-classic/sk-3339 | dsl | 4 / 0 / 0 |
| 陈群 (msgs-3338-classic) | msgs-3338-classic/sk-3340 | dsl | 2 / 0 / 0 |
| 杨阜 (msgs-3664-classic) | msgs-3664-classic/sk-3667 | dsl | 1 / 0 / 0 |
| 杨阜 (msgs-3664-classic) | msgs-3664-classic/sk-3668 | dsl | 4 / 0 / 0 |
| 牵招 (msgs-12848-classic) | msgs-12848-classic/sk-12853 | dsl | 3 / 0 / 0 |
| 牵招 (msgs-12848-classic) | msgs-12848-classic/sk-12854 | dsl | 1 / 0 / 0 |
| 界马岱 (msgs-1556-classic) | msgs-1556-classic/sk-4778 | dsl | 1 / 0 / 0 |
| 界马岱 (msgs-1556-classic) | msgs-1556-classic/sk-4780 | dsl | 4 / 0 / 0 |
| 乐进 (msgs-2224-classic) | msgs-2224-classic/sk-2227 | dsl | 5 / 0 / 0 |
| 毌丘俭 (msgs-3120-classic) | msgs-3120-classic/sk-3121 | dsl | 1 / 0 / 0 |
| 毌丘俭 (msgs-3120-classic) | msgs-3120-classic/sk-3122 | dsl | 2 / 0 / 0 |

逐技能的候选 Effect 列表、绑定引用、可执行入口、宿主调用和状态修改位置保留在 JSON。解析覆盖导入常量、绑定对象 key、数组 map、解构及有限纯数据工厂；宽泛联合类型中的所有字符串不会自动视为技能入口。

映射选取最近的 if/case 语法区域并跟随可解析的局部/能力辅助函数；通用引擎函数保留为宿主调用边界，以免把整个调度器的 Effect 集合归到一个技能上。分支内部仍不做路径或参数求值，成员写入也可能是局部容器，因此这些都是可审阅候选。数据工厂的验证分支不会执行，提取键不代表通过运行时准入。

分离存储的版本与技能 ID 须有唯一的模块内版本依据。已安装 DSL 规则同时核对实际归属、ID、操作和分派函数。纯查询记录返回表达式，回调记录形参、调用位置和实参函数。

### 代表性追踪

| 精确技能键 | Effect 候选 | 代表性执行证据 |
| --- | --- | --- |
| msgs-13406-classic/sk-13408 | logSkill | modifier, addUseDamage, announce, countUse, denyResponse, onCount |
| msgs-2846-classic/sk-2847 | draw, logSkill | announce, atClose, countUse, draw |
| msgs-1990-classic/sk-1991 | draw, eventChoice, eventTurnOver, logSkill | announce, choose, draw, turnOver |

## Effect 类型总表

每个 kind 必须找到类型化构造和实际执行的 switch 分支。共用标签指向同一实现。JSON 中另列后续 Effect、宿主调用、辅助函数、写入目标和未解间接调用。

| kind | 声明模块 | 生产位置数 | 分派引用数 | 执行分支 |
| --- | --- | ---: | ---: | --- |
| ability | engine/abilities/jobs.ts | 24 | 2 | engine/effects.ts#L137 |
| afterDamage | engine/model.ts | 6 | 6 | engine/effects.ts#L202 |
| apply | engine/model.ts | 1 | 1 | engine/effects.ts#L183 |
| applyDamage | engine/model.ts | 13 | 3 | engine/effects.ts#L188 |
| assist | engine/model.ts | 3 | 2 | engine/effects.ts#L143 |
| attack | engine/model.ts | 7 | 2 | engine/effects.ts#L234 |
| authority | engine/abilities/authority.ts | 8 | 2 | engine/effects.ts#L120 |
| blackPair | engine/model.ts | 2 | 1 | engine/effects.ts#L107 |
| bluff | engine/abilities/bluff.ts | 5 | 4 | engine/effects.ts#L110 |
| borrow | engine/model.ts | 6 | 1 | engine/effects.ts#L244 |
| bus | engine/model.ts | 1 | 9 | engine/effects.ts#L148 |
| camp | engine/abilities/camp.ts | 3 | 1 | engine/effects.ts#L92 |
| cancel | engine/model.ts | 2 | 1 | engine/effects.ts#L164 |
| chain | engine/abilities/chain.ts | 6 | 2 | engine/effects.ts#L90 |
| challenge | engine/atomic/challenges.ts | 5 | 3 | engine/effects.ts#L213 |
| charge | engine/contest/types.ts | 1 | 2 | engine/effects.ts#L140 |
| chooseAllocation | engine/atomic/transfers.ts | 2 | 3 | engine/effects.ts#L215 |
| claim | engine/atomic/claims.ts | 1 | 5 | engine/effects.ts#L131 |
| clearDelay | engine/contest/types.ts | 2 | 2 | engine/effects.ts#L140 |
| closeDrink | engine/model.ts | 1 | 1 | engine/effects.ts#L149 |
| closeOrders | engine/model.ts | 1 | 2 | engine/effects.ts#L125 |
| collection | engine/atomic/collections.ts | 1 | 6 | engine/effects.ts#L132 |
| commitPlay | engine/model.ts | 2 | 1 | engine/effects.ts#L181 |
| control | engine/abilities/control.ts | 11 | 2 | engine/effects.ts#L128 |
| counsel | engine/abilities/counsel.ts | 7 | 1 | engine/effects.ts#L116 |
| counter | engine/model.ts | 5 | 3 | engine/effects.ts#L239 |
| damage | engine/model.ts | 33 | 5 | engine/effects.ts#L187 |
| damageResponse | engine/atomic/counters.ts | 1 | 4 | engine/effects.ts#L204 |
| decisionChoice | engine/atomic/decisions.ts | 4 | 3 | engine/effects.ts#L220 |
| defiance | engine/abilities/defiance.ts | 3 | 1 | engine/effects.ts#L111 |
| delayAction | engine/atomic/delays.ts | 5 | 3 | engine/effects.ts#L209 |
| discard | engine/model.ts | 33 | 2 | engine/effects.ts#L258 |
| distress | engine/model.ts | 4 | 3 | engine/effects.ts#L112 |
| distribute | engine/atomic/events.ts | 2 | 3 | engine/effects.ts#L228 |
| donate | engine/atomic/gifts.ts | 3 | 2 | engine/effects.ts#L154 |
| draw | engine/model.ts | 120 | 4 | engine/effects.ts#L263 |
| drawExchange | engine/atomic/sets.ts | 1 | 2 | engine/effects.ts#L217 |
| duel | engine/model.ts | 10 | 2 | engine/effects.ts#L240 |
| economy | engine/abilities/economy.ts | 9 | 2 | engine/effects.ts#L130 |
| endurance | engine/abilities/endurance.ts | 7 | 2 | engine/effects.ts#L89 |
| evade | engine/model.ts | 6 | 1 | engine/effects.ts#L235 |
| eventChoice | engine/atomic/events.ts | 1 | 3 | engine/effects.ts#L226 |
| eventCondition | engine/atomic/events.ts | 1 | 3 | engine/effects.ts#L223 |
| eventGifts | engine/atomic/events.ts | 3 | 3 | engine/effects.ts#L225 |
| eventStart | engine/atomic/events.ts | 3 | 2 | engine/effects.ts#L227 |
| eventTurnOver | engine/atomic/events.ts | 3 | 1 | engine/effects.ts#L224 |
| execution | engine/abilities/sentence.ts | 1 | 1 | engine/effects.ts#L103 |
| extraTurn | engine/model.ts | 4 | 2 | engine/game.ts#L331 |
| field | engine/atomic/fields.ts | 6 | 3 | engine/effects.ts#L205 |
| finishCapture | engine/atomic/transfers.ts | 1 | 2 | engine/effects.ts#L215 |
| flag | engine/model.ts | 98 | 1 | engine/effects.ts#L230 |
| forecast | engine/abilities/weather.ts | 4 | 1 | engine/effects.ts#L96 |
| four | engine/abilities/four.ts | 9 | 2 | engine/effects.ts#L95 |
| gain | engine/model.ts | 10 | 3 | engine/effects.ts#L260 |
| gateReply | engine/atomic/intercepts.ts | 3 | 3 | engine/effects.ts#L208 |
| gift | engine/model.ts | 19 | 2 | engine/effects.ts#L232 |
| giftOffer | engine/atomic/transfers.ts | 5 | 2 | engine/effects.ts#L215 |
| handOrder | engine/atomic/records.ts | 4 | 3 | engine/effects.ts#L133 |
| heal | engine/model.ts | 22 | 2 | engine/effects.ts#L264 |
| helped | engine/model.ts | 2 | 1 | engine/effects.ts#L144 |
| hit | engine/model.ts | 4 | 1 | engine/effects.ts#L236 |
| hitReply | engine/atomic/intercepts.ts | 4 | 2 | engine/effects.ts#L207 |
| honor | engine/abilities/honor.ts | 6 | 1 | engine/effects.ts#L118 |
| ice | engine/model.ts | 2 | 1 | engine/effects.ts#L238 |
| inquiry | engine/abilities/inquiry.ts | 5 | 2 | engine/effects.ts#L123 |
| insight | engine/model.ts | 2 | 1 | engine/effects.ts#L115 |
| insist | engine/abilities/vows.ts | 1 | 2 | engine/effects.ts#L122 |
| inspection | engine/abilities/inspection.ts | 8 | 2 | engine/effects.ts#L108 |
| invasionEnd | engine/abilities/invasion.ts | 2 | 4 | engine/effects.ts#L129 |
| judge | engine/model.ts | 1 | 2 | engine/effects.ts#L168 |
| judgeResult | engine/model.ts | 1 | 1 | engine/effects.ts#L173 |
| judgeReward | engine/model.ts | 1 | 1 | engine/effects.ts#L172 |
| judgeStart | engine/model.ts | 13 | 1 | engine/effects.ts#L169 |
| judgment | engine/atomic/judgments.ts | 5 | 2 | engine/effects.ts#L211 |
| launch | engine/model.ts | 9 | 3 | engine/effects.ts#L180 |
| legacy | engine/abilities/awakening.ts | 12 | 1 | engine/effects.ts#L127 |
| logSkill | engine/model.ts | 121 | 2 | engine/effects.ts#L229 |
| loseHp | engine/model.ts | 13 | 3 | engine/effects.ts#L200 |
| loseMaxHp | engine/model.ts | 11 | 3 | engine/effects.ts#L200 |
| maneuver | engine/abilities/maneuvers.ts | 5 | 2 | engine/effects.ts#L126 |
| march | engine/contest/types.ts | 2 | 3 | engine/effects.ts#L140 |
| market | engine/model.ts | 2 | 2 | engine/effects.ts#L260 |
| mask | engine/abilities/masks.ts | 9 | 1 | engine/effects.ts#L109 |
| matching | engine/abilities/deposits.ts | 4 | 2 | engine/effects.ts#L97 |
| miss | engine/model.ts | 2 | 2 | engine/effects.ts#L237 |
| mission | engine/contest/types.ts | 2 | 2 | engine/effects.ts#L140 |
| next | engine/model.ts | 1 | 3 | engine/game.ts#L315 |
| offer | engine/atomic/offers.ts | 26 | 13 | engine/effects.ts#L219 |
| payment | engine/abilities/payment.ts | 8 | 3 | engine/effects.ts#L136 |
| perform | engine/model.ts | 2 | 1 | engine/effects.ts#L182 |
| phase | engine/model.ts | 7 | 3 | engine/game.ts#L308 |
| phaseBody | engine/model.ts | 3 | 4 | engine/game.ts#L312 |
| phaseCost | engine/atomic/phase-costs.ts | 1 | 3 | engine/effects.ts#L134 |
| phaseHooks | engine/phase-hooks.ts | 1 | 2 | engine/game.ts#L313 |
| programStep | engine/atomic/actions.ts | 1 | 2 | engine/effects.ts#L231 |
| progress | engine/atomic/progress.ts | 1 | 2 | engine/effects.ts#L153 |
| provision | engine/abilities/provisions.ts | 11 | 2 | engine/effects.ts#L124 |
| rage | engine/abilities/rage.ts | 6 | 1 | engine/effects.ts#L91 |
| reaction | engine/atomic/reactions.ts | 2 | 3 | engine/effects.ts#L152 |
| recon | engine/contest/types.ts | 2 | 2 | engine/effects.ts#L140 |
| recordReply | engine/atomic/records.ts | 1 | 4 | engine/effects.ts#L212 |
| redraw | engine/contest/types.ts | 2 | 2 | engine/effects.ts#L140 |
| refund | engine/atomic/refunds.ts | 1 | 3 | engine/effects.ts#L203 |
| replaceJudge | engine/model.ts | 5 | 2 | engine/effects.ts#L170 |
| replyAllocation | engine/atomic/transfers.ts | 1 | 3 | engine/effects.ts#L215 |
| request | engine/model.ts | 4 | 1 | engine/effects.ts#L145 |
| rescue | engine/model.ts | 6 | 10 | engine/effects.ts#L252 |
| reserve | engine/atomic/reserves.ts | 1 | 4 | engine/effects.ts#L206 |
| resolveReply | engine/model.ts | 1 | 2 | engine/effects.ts#L142 |
| resume | engine/model.ts | 8 | 2 | engine/game.ts#L314 |
| seizure | engine/abilities/seizure.ts | 5 | 5 | engine/effects.ts#L88 |
| selectSkill | engine/model.ts | 3 | 2 | engine/effects.ts#L221 |
| sentence | engine/abilities/sentence.ts | 1 | 2 | engine/effects.ts#L98 |
| sequence | engine/atomic/sequences.ts | 1 | 6 | engine/effects.ts#L218 |
| setStep | engine/atomic/sets.ts | 3 | 1 | engine/effects.ts#L217 |
| settle | engine/model.ts | 8 | 1 | engine/effects.ts#L184 |
| show | engine/model.ts | 2 | 2 | engine/effects.ts#L266 |
| silver | engine/model.ts | 2 | 1 | engine/effects.ts#L146 |
| skill | engine/model.ts | 5 | 1 | engine/effects.ts#L201 |
| skip | engine/model.ts | 6 | 1 | engine/game.ts#L309 |
| slots | engine/abilities/slots.ts | 8 | 1 | engine/effects.ts#L114 |
| staged | engine/atomic/staged.ts | 2 | 3 | engine/effects.ts#L214 |
| stance | engine/abilities/vows.ts | 1 | 1 | engine/effects.ts#L121 |
| stars | engine/model.ts | 5 | 2 | engine/effects.ts#L222 |
| start | engine/model.ts | 5 | 2 | engine/game.ts#L307 |
| stockSearch | engine/atomic/stocks.ts | 1 | 2 | engine/effects.ts#L135 |
| store | engine/model.ts | 3 | 1 | engine/effects.ts#L233 |
| strategy | engine/abilities/strategy.ts | 10 | 3 | engine/effects.ts#L94 |
| strikeChoice | engine/atomic/strikes.ts | 3 | 2 | engine/effects.ts#L151 |
| strings | engine/abilities/strings.ts | 10 | 1 | engine/effects.ts#L113 |
| study | engine/abilities/study.ts | 6 | 2 | engine/effects.ts#L119 |
| suit | engine/atomic/suits.ts | 4 | 2 | engine/effects.ts#L210 |
| supply | engine/contest/types.ts | 1 | 2 | engine/effects.ts#L140 |
| support | engine/contest/types.ts | 2 | 3 | engine/effects.ts#L140 |
| swapJudge | engine/model.ts | 2 | 3 | engine/effects.ts#L171 |
| take | engine/model.ts | 13 | 3 | engine/effects.ts#L265 |
| talent | engine/contest/types.ts | 1 | 2 | engine/effects.ts#L140 |
| target | engine/model.ts | 16 | 6 | engine/effects.ts#L178 |
| targetCheck | engine/model.ts | 1 | 1 | engine/effects.ts#L150 |
| time | engine/model.ts | 13 | 6 | engine/effects.ts#L155 |
| trade | engine/contest/types.ts | 4 | 3 | engine/effects.ts#L140 |
| trait | engine/traits.ts | 8 | 1 | engine/effects.ts#L138 |
| transfer | engine/model.ts | 1 | 1 | engine/effects.ts#L177 |
| tribute | engine/abilities/tribute.ts | 3 | 1 | engine/effects.ts#L93 |
| twin | engine/model.ts | 1 | 1 | engine/effects.ts#L147 |
| unveil | engine/contest/types.ts | 3 | 2 | engine/effects.ts#L140 |
| validate | engine/model.ts | 1 | 1 | engine/effects.ts#L179 |
| ward | engine/contest/types.ts | 1 | 2 | engine/effects.ts#L140 |
| writ | engine/abilities/writ.ts | 7 | 1 | engine/effects.ts#L117 |

## 尚未静态闭合的部分

未定位分派引用：无。

没有静态可达 Effect 构造的技能共 33 个，逐项列于 JSON。它们可能只有宿主调用、状态修改或查询规则，0 个 Effect 不自动判成缺失技能。

有未解析映射事项的技能：无。无未解析事项也只说明找到了本工具支持的静态证据，不代表技能语义已被完整识别。

动态技能获得或展示位置 5 处，动态能力查询 44 处，动态 Effect 判别值 0 处，全部保留于 JSON。静态来源集合无法证明某个时点的角色具备该技能。

类型求解完整列举 Effect 的有限判别值；技能映射不承担事件顺序、选择窗口、宿主行为或技能文字等价的证明。P0 库存完成也不等于 P1–P8 的所有迁移完成。
