import type { QueryPoint } from "../skill-dsl/queries.ts";
import type { Operation, Program, Rule } from "../ruleset/language.ts";

export type OperationName = "draw"|"heal"|"damage"|"loseHp"|"loseMaxHp"|
  "extraTurn"|"takeJudgement"|"mark"|"announce"|"signal";

export type ActionCapability = "confirmAction"|"selectCards"|"selectTargets"|"payCards"|"giftCards"|"store"|
  "duel"|"progress"|"chooseSuit"|"sampleHand"|"moveCard"|"revealCard"|"differentSuit";

export type EventCapability = "recordChoice"|"sampleOwned"|"useEquipment"|"shield"|"schedule"|"matchHand"|
  "ifHandBelow"|"turnOver"|"giveUpTo"|"choose"|"claim"|"take"|"arrangeTop"|"judge"|"turnBonus"|
  "distribute"|"nextPoint"|"again"|"resolveStrike"|"resumeUse";

export type ReactionCapability="firstSuit"|"afterUse"|"discardZone"|"linkSeat"|"mirrorActual"|"effectiveColor"|"linkedCount"|"originalTargets"|"cancelSelf"|"familyChoice"|"restrictHand";

export type GiftCapability="rankSum"|"dealByCap"|"limitByCap"|"singleAttack"|"trackUse"|"blindOrGear"|"giveExact"|"revealHand"|"absentNames"|"distinctRefill"|"discardHistory"|"mayUsePhysical"|"returnDiscard";

export type FieldCapability="afterEvade"|"deposit"|"releaseField"|"subtractAttack"|"drawPer"|"extraAttackPer"|"upToPoints"|"fieldLimit"|"fieldThreshold"|"grantAction"|"ifMoreHand"|"targetsOther"|"discardBoard"|"swapEqual";

export type OfferCapability="canDuel"|"forceOwned"|"replyAttack"|"equipmentReply"|"noReply"|"otherFamily"|"usageFlag"|"discardViewed"|"distanceOne"|"hasDodge"|"inspectHand"|"postPriceHigher"|"virtualUse"|"turnTarget";

export type SetCapability="seatOrder"|"release"|"faceUp"|"searchRank"|"priceColor"|"rememberRank"|"multiple"|"divisor"|"returnEqual";

export type TransferCapability="targetRadius"|"giveOther"|"captureUse"|"moveSet"|"banGains"|"extraUse"|"boostNext"|"followAttack";

export type InterceptCapability="distanceCredit"|"payOr"|"adjustHit"|"discardSlot"|"hitGuard"|"banMaterials";

export type ChallengeCapability = "afterCostRange"|"higherHp"|"comparable"|"compareRanks"|"chooseInRange"|"preventFrom"|"discardRandom";

export type HistoryCapability = "countUse"|"onCount"|"atClose"|"denyResponse"|"addUseDamage"|
  "reduceDistance"|"allNear"|"ignoreArmor"|"moreTargets";

export type Capability = Readonly<{
  id:string;
  operation:OperationName|"ask"|"modifier"|QueryPoint|ActionCapability|EventCapability|HistoryCapability|ChallengeCapability|InterceptCapability|TransferCapability|SetCapability|OfferCapability|FieldCapability|GiftCapability|ReactionCapability;
  reads:readonly string[];
  writes:readonly string[];
  suspends:boolean;
  contracts:readonly string[];
  boundary:string;
}>;

const definitions:Capability[]=[
  {id:"history.firstSuit",operation:"firstSuit",reads:["physical","effective","suit","turn"],writes:["history"],suspends:false,
    contracts:["OpenSha.Reaction.fresh_iff"],boundary:"Record exactly one previously unseen effective suit of a committed single-card use."},
  {id:"schedule.afterUse",operation:"afterUse",reads:["history","use","stack"],writes:["history","stack"],suspends:true,
    contracts:["OpenSha.Reaction.pop_last"],boundary:"Release only the most recently suspended use, after its settlement."},
  {id:"choice.discardZone",operation:"discardZone",reads:["zones","seats","permissions"],writes:["choice","transfers","discard"],suspends:true,
    contracts:["OpenSha.Reaction.visible_only"],boundary:"Show the owner actual hand cards and other players only public zones or one opaque choice."},
  {id:"history.linkSeat",operation:"linkSeat",reads:["seats","window"],writes:["relations"],suspends:true,
    contracts:["OpenSha.Reaction.other_seat"],boundary:"A mandatory opening choice names one other living seat."},
  {id:"events.mirrorActual",operation:"mirrorActual",reads:["relations","events","turn"],writes:["flags","stack"],suspends:true,
    contracts:["OpenSha.Reaction.mirror_scope"],boundary:"Copy an actual recovery or damage once per related event."},
  {id:"judgement.effectiveColor",operation:"effectiveColor",reads:["revealed","modifiers"],writes:["stack"],suspends:true,
    contracts:["OpenSha.Reaction.color_cases"],boundary:"Resolve the final suit after replacements and select the corresponding branch."},
  {id:"count.linkedCount",operation:"linkedCount",reads:["relations","target"],writes:[],suspends:false,
    contracts:["OpenSha.Reaction.plain_count","OpenSha.Reaction.linked_count"],boundary:"Apply the override only when the target is the recorded seat."},
  {id:"filter.originalTargets",operation:"originalTargets",reads:["use","target"],writes:[],suspends:false,
    contracts:["OpenSha.Reaction.target_membership"],boundary:"Test membership and the distinct count before individual cancellations."},
  {id:"use.cancelSelf",operation:"cancelSelf",reads:["source","target","card","stack"],writes:["stack"],suspends:false,
    contracts:["OpenSha.Reaction.cancel_one"],boundary:"Remove one matching target while retaining all earlier and later entries."},
  {id:"choice.familyChoice",operation:"familyChoice",reads:["damage","source","turn"],writes:["choice","flags"],suspends:true,
    contracts:["OpenSha.Reaction.family_range"],boundary:"Offer a closed category set only once per damage event."},
  {id:"limit.restrictHand",operation:"restrictHand",reads:["flags","turn","actor","hand","costs"],writes:[],suspends:false,
    contracts:["OpenSha.Reaction.hand_scope"],boundary:"Reject blocked physical hand materials until the turn changes."},
  {id:"choice.rankSum",operation:"rankSum",reads:["cards","ranks","reserved"],writes:["choice"],suspends:true,
    contracts:["OpenSha.Gift.prefix_possible"],boundary:"Require a subset of the unreserved cards reaching the exact remaining sum."},
  {id:"deal.dealByCap",operation:"dealByCap",reads:["maxHp","loadout"],writes:["deck","hand","transfers"],suspends:true,
    contracts:["OpenSha.Gift.opening_cap"],boundary:"Draw at the initial deal using the actual role-adjusted maximum."},
  {id:"limit.limitByCap",operation:"limitByCap",reads:["maxHp","loadout"],writes:[],suspends:false,
    contracts:["OpenSha.Gift.hand_cap"],boundary:"Contribute the current maximum, independent of current health."},
  {id:"choice.singleAttack",operation:"singleAttack",reads:["hand","family","permissions"],writes:["choice"],suspends:true,
    contracts:["OpenSha.Gift.attack_cost"],boundary:"Require one physical attack, including either elemental variant."},
  {id:"history.trackUse",operation:"trackUse",reads:["play","card","turn","transfers"],writes:["tracker","hand","deck"],suspends:true,
    contracts:["OpenSha.Gift.reward_scope","OpenSha.Gift.forget_departure"],boundary:"Reward only a printed use by the original recipient on departure from hand."},
  {id:"choice.blindOrGear",operation:"blindOrGear",reads:["seats","equipment","hand","permissions"],writes:["choice","transfers","random"],suspends:true,
    contracts:["OpenSha.Gift.hidden_index"],boundary:"Select by public equipment identity or a single blind hand option."},
  {id:"cost.giveExact",operation:"giveExact",reads:["hp","owned","permissions"],writes:["choice","hand","transfers"],suspends:true,
    contracts:["OpenSha.Gift.gift_available"],boundary:"Require distinct owned materials, capped at the available legal pool."},
  {id:"visibility.revealHand",operation:"revealHand",reads:["hand"],writes:["events"],suspends:false,
    contracts:["OpenSha.Gift.reveal_all"],boundary:"Publish exactly the hand of the registered owner before asking the other seat."},
  {id:"filter.absentNames",operation:"absentNames",reads:["hand","recipient","names"],writes:[],suspends:false,
    contracts:["OpenSha.Gift.absent_filter"],boundary:"Compare the complete batch against original card names and group elemental attacks."},
  {id:"cards.distinctRefill",operation:"distinctRefill",reads:["names","hand"],writes:["choice","deck","transfers"],suspends:true,
    contracts:["OpenSha.Gift.refill_bounded"],boundary:"Refill up to the number of different donated names, floored at zero."},
  {id:"history.discardHistory",operation:"discardHistory",reads:["actor","discard","cause"],writes:["history"],suspends:false,
    contracts:["OpenSha.Gift.discard_owner"],boundary:"Only a discard by the active seat is remembered for its current turn."},
  {id:"use.mayUsePhysical",operation:"mayUsePhysical",reads:["history","hand","permissions"],writes:["choice","stack","transfers"],suspends:true,
    contracts:["OpenSha.Gift.same_physical"],boundary:"Offer only the restored instance, with normal target and range gates."},
  {id:"cards.returnDiscard",operation:"returnDiscard",reads:["discard","turn","history"],writes:["hand","discard","transfers"],suspends:true,
    contracts:["OpenSha.Gift.return_member"],boundary:"Return one card in both the discard pile and the current turn log."},
  {id:"trigger.afterEvade",operation:"afterEvade",reads:["dodge","owner","turn","sequence","flags"],writes:["choice","flags"],suspends:true,
    contracts:["OpenSha.Field.evade_guard"],boundary:"Accept a single physical or trusted virtual evasion for its owner or the active seat."},
  {id:"cards.deposit",operation:"deposit",reads:["origin","cards"],writes:["table","fields","transfers"],suspends:false,
    contracts:["OpenSha.Field.attached_increases"],boundary:"Move from one physical zone through the table into an attached pile."},
  {id:"cards.releaseField",operation:"releaseField",reads:["fields"],writes:["fields","table","discard","transfers"],suspends:false,
    contracts:["OpenSha.Field.remove_only_owned"],boundary:"Detach a chosen attached card or the whole pile before the following effect."},
  {id:"quota.subtractAttack",operation:"subtractAttack",reads:["flags","phase","budget"],writes:[],suspends:false,
    contracts:["OpenSha.Field.saturating_budget"],boundary:"Subtract each live attack restriction once and saturate at zero."},
  {id:"cards.drawPer",operation:"drawPer",reads:["count","coefficient","deck"],writes:["hand","deck","transfers"],suspends:true,
    contracts:["OpenSha.Field.draw_total"],boundary:"Multiply by the original count before moving cards or resolving the awarded draw."},
  {id:"quota.extraAttackPer",operation:"extraAttackPer",reads:["flags","phase","coefficient"],writes:[],suspends:false,
    contracts:["OpenSha.Field.extra_count"],boundary:"Count only release flags from the active program."},
  {id:"choice.upToPoints",operation:"upToPoints",reads:["damage","hand","equipment"],writes:["choice"],suspends:true,
    contracts:["OpenSha.Field.bounded_selection"],boundary:"Use the unresolved amount, distinct owned cards and an optional early finish."},
  {id:"limit.fieldLimit",operation:"fieldLimit",reads:["fields","loadout"],writes:[],suspends:false,
    contracts:["OpenSha.Field.limit_bonus"],boundary:"Add exactly the number of attached cards for an active limit modifier."},
  {id:"filter.fieldThreshold",operation:"fieldThreshold",reads:["phase","fields","dead","spent"],writes:[],suspends:false,
    contracts:["OpenSha.Field.threshold_members"],boundary:"Check the declared minimum pile, deaths and unspent source at preparation."},
  {id:"grant.grantAction",operation:"grantAction",reads:["source","spent","flags"],writes:["spent","health"],suspends:true,
    contracts:["OpenSha.Field.grant_requires_source","OpenSha.Field.once_per_phase"],boundary:"Bind the action to its original source, lifetime and maximum health cost."},
  {id:"filter.ifMoreHand",operation:"ifMoreHand",reads:["source","target","hand"],writes:[],suspends:false,
    contracts:["OpenSha.Field.strictly_more"],boundary:"Compare hand sizes only after drawing, including when targeting the owner."},
  {id:"history.targetsOther",operation:"targetsOther",reads:["owner","targets","phase"],writes:["useCount"],suspends:false,
    contracts:["OpenSha.Field.counts_other"],boundary:"Count a multi-target use once exactly when another seat was targeted."},
  {id:"cards.discardBoard",operation:"discardBoard",reads:["fields","equipment","delays"],writes:["discard","transfers"],suspends:true,
    contracts:["OpenSha.Field.board_price"],boundary:"Require a live target and an actual equipment or delay after paying from attachments."},
  {id:"cards.swapEqual",operation:"swapEqual",reads:["fields","hand","choice"],writes:["hand","fields","transfers"],suspends:true,
    contracts:["OpenSha.Field.matching_ownership","OpenSha.Field.matching_size"],boundary:"Validate both disjoint sides of an equal exchange against the original two zones."},
  {id:"filter.canDuel",operation:"canDuel",reads:["life","hand","permissions"],writes:[],suspends:false,
    contracts:["OpenSha.Offer.first_match"],boundary:"Check duel eligibility after discard reactions and before the virtual use."},
  {id:"choice.forceOwned",operation:"forceOwned",reads:["hand","equipment","target"],writes:["prompt","continuations"],suspends:true,
    contracts:["OpenSha.Offer.owned_reply"],boundary:"A compulsory reply selects one physical hand or equipment card from its owner."},
  {id:"filter.replyAttack",operation:"replyAttack",reads:["reply","face"],writes:[],suspends:false,
    contracts:["OpenSha.Offer.matched_priority"],boundary:"Classify a discarded attack before testing the life comparison."},
  {id:"response.equipmentReply",operation:"equipmentReply",reads:["phase","owner","price","hand","equipment"],writes:["prompt","transfers","receipts"],suspends:true,
    contracts:["OpenSha.Offer.other_end","OpenSha.Offer.exclusive","OpenSha.Offer.only_gear_draws","OpenSha.Offer.no_self"],boundary:"Record an exclusive draw or harm proposal for the paid end window, including nested equipment effects."},
  {id:"filter.noReply",operation:"noReply",reads:["reply"],writes:[],suspends:false,
    contracts:["OpenSha.Offer.first_match"],boundary:"An empty optional payment chooses the declared fallback."},
  {id:"filter.otherFamily",operation:"otherFamily",reads:["shown","hand","family"],writes:[],suspends:false,
    contracts:["OpenSha.Offer.family_excluded","OpenSha.Offer.delayed_is_trick"],boundary:"Block every family among the public cards, treating delayed tricks as tricks."},
  {id:"limit.usageFlag",operation:"usageFlag",reads:["phase","owner","flags"],writes:["flags"],suspends:false,
    contracts:["OpenSha.Offer.pay_once"],boundary:"Charge a phase limit only on confirmation."},
  {id:"card.discardViewed",operation:"discardViewed",reads:["owner","target","hand","permissions"],writes:["discard","transfers","events"],suspends:true,
    contracts:["OpenSha.Offer.observed_owned"],boundary:"Discard one still available card from the inspected target hand."},
  {id:"distance.distanceOne",operation:"distanceOne",reads:["owner","target","turn"],writes:["flags"],suspends:false,
    contracts:["OpenSha.Offer.range_flag"],boundary:"Bind the directed override to the active owner, target, and turn."},
  {id:"filter.hasDodge",operation:"hasDodge",reads:["target","hand","face"],writes:[],suspends:false,
    contracts:["OpenSha.Offer.matched_priority"],boundary:"Inspect the actual hand on resumption after life loss."},
  {id:"choice.inspectHand",operation:"inspectHand",reads:["owner","target","life","depth","hand"],writes:["prompt","continuations"],suspends:true,
    contracts:["OpenSha.Offer.only_actor","OpenSha.Offer.observed_owned"],boundary:"Only the paying owner receives the live hand at the matching resume depth."},
  {id:"filter.postPriceHigher",operation:"postPriceHigher",reads:["owner","target","hp"],writes:[],suspends:false,
    contracts:["OpenSha.Offer.first_match","OpenSha.Offer.matched_priority"],boundary:"Compare current life after any resulting equipment or recovery steps."},
  {id:"use.virtualUse",operation:"virtualUse",reads:["owner","target","permissions","anchor"],writes:["use","continuations","modes"],suspends:true,
    contracts:["OpenSha.Offer.matched_operation"],boundary:"Enter the normal use pipeline with an empty material list and an existing display anchor."},
  {id:"status.turnTarget",operation:"turnTarget",reads:["owner","target","reply","orientation"],writes:["orientation","edits"],suspends:false,
    contracts:["OpenSha.Offer.matched_operation"],boundary:"Flip the responding seat only on the declared decline branch."},
  {id:"target.seatOrder",operation:"seatOrder",reads:["owner","seats","selection"],writes:[],suspends:false,
    contracts:["OpenSha.SelectionSet.order_member","OpenSha.SelectionSet.distinct_owned","OpenSha.Intent.group_owner","OpenSha.Distribution.draw_visits"],boundary:"Only valid distinct selected seats participate, in clockwise order from the active seat."},
  {id:"status.release",operation:"release",reads:["target","linked"],writes:["linked","edits"],suspends:false,
    contracts:["OpenSha.SelectionSet.released"],boundary:"Remove selected links before any of the queued damage effects."},
  {id:"status.faceUp",operation:"faceUp",reads:["target","faceDown"],writes:["faceDown","edits"],suspends:false,
    contracts:["OpenSha.SelectionSet.turned_up"],boundary:"Turn a selected face-down player upright without flipping an upright player."},
  {id:"card.searchRank",operation:"searchRank",reads:["cards","ranks","drawPile","rng"],writes:["drawPile","rng","hand","transfers"],suspends:false,
    contracts:["OpenSha.SelectionSet.rank_range","OpenSha.SelectionSet.bill_order"],boundary:"Sum ranks of charged cards modulo the supplied bound, with zero as the bound. Search the current pile only."},
  {id:"choice.priceColor",operation:"priceColor",reads:["selection","suits"],writes:[],suspends:false,
    contracts:["OpenSha.SelectionSet.penalty_witness","OpenSha.SelectionSet.owed_cards"],boundary:"An existential color test over exactly the charged physical price, including equipment."},
  {id:"history.rememberRank",operation:"rememberRank",reads:["use","reply","materials"],writes:["history"],suspends:false,
    contracts:["OpenSha.SelectionSet.broken","OpenSha.SelectionSet.accepted_first"],boundary:"Only a committed use or counter advances history. No physical rank breaks the chain."},
  {id:"history.multiple",operation:"multiple",reads:["history","rank"],writes:[],suspends:false,
    contracts:["OpenSha.SelectionSet.unlimited","OpenSha.Intent.multiple_iff"],boundary:"Apply count relief only for an owned, recorded rank and an exact positive multiple."},
  {id:"history.divisor",operation:"divisor",reads:["history","rank"],writes:[],suspends:false,
    contracts:["OpenSha.SelectionSet.drawing"],boundary:"A divisor can also be a multiple. The two tests are independent."},
  {id:"card.returnEqual",operation:"returnEqual",reads:["hand","equipment","price","owner"],writes:["hand","equipment","transfers"],suspends:true,
    contracts:["OpenSha.SelectionSet.return_count","OpenSha.SelectionSet.bill_order"],boundary:"A private return payment matches the incoming hand and real draws, including a short pile."},
  {id:"filter.targetRadius",operation:"targetRadius",reads:["use","target","equipment","distance"],writes:[],suspends:false,
    contracts:["OpenSha.Transfer.radius_required"],boundary:"Check each target separately against the observer's own distance after commitment."},
  {id:"card.giveOther",operation:"giveOther",reads:["target","hand","equipment","permissions"],writes:["hand","equipment","transfers"],suspends:true,
    contracts:["OpenSha.Transfer.gift_authority","OpenSha.Transfer.accepted_opening"],boundary:"Recompute eligible gifts after draw. A self target pays no gift and another recipient decides equipment use."},
  {id:"event.captureUse",operation:"captureUse",reads:["use","target","response","transfers"],writes:["useRecord"],suspends:true,
    contracts:["OpenSha.Transfer.excludes_targets","OpenSha.Transfer.material_witness"],boundary:"Bind responses to one pending use. A virtual response can prevent recovery but has no transferable card."},
  {id:"card.moveSet",operation:"moveSet",reads:["useRecord","resolving","discard"],writes:["hand","transfers","resolving","discard"],suspends:false,
    contracts:["OpenSha.Transfer.material_witness"],boundary:"Move the still available physical materials once to the selected beneficiary. Expire the claim when a card leaves discard."},
  {id:"use.banGains",operation:"banGains",reads:["useRecord","transfers"],writes:["useRecord"],suspends:false,
    contracts:["OpenSha.Transfer.banned_received"],boundary:"Only material received by the owner is ineligible for further uses this turn."},
  {id:"use.extra",operation:"extraUse",reads:["quota","selection"],writes:["quota"],suspends:false,
    contracts:["OpenSha.Transfer.quota_grows"],boundary:"Add the selected branch's allowance to the phase quota. Other gates remain in force."},
  {id:"use.boostNext",operation:"boostNext",reads:["selection","use"],writes:["useRecord","bonus"],suspends:false,
    contracts:["OpenSha.Transfer.consume_once","OpenSha.Transfer.retained"],boundary:"A single pending damage credit is consumed by the next matching use."},
  {id:"use.followAttack",operation:"followAttack",reads:["recipient","hand","reach","permissions"],writes:["use","transfers","modes"],suspends:true,
    contracts:["OpenSha.Transfer.paid_reachable"],boundary:"Only a held physical attack in range can follow a transfer. The forced use must pay that card and debit the correct mode."},
  {id:"range.credit",operation:"distanceCredit",reads:["life","hp","maxHp","loadout"],writes:[],suspends:false,
    contracts:["OpenSha.Intercept.positive","OpenSha.Intercept.nonincreasing"],boundary:"Subtract a constant or current missing HP on an outward query. Cap the reduction at distance one."},
  {id:"damage.guard",operation:"hitGuard",reads:["damage","use","distance","equipment","supply"],writes:[],suspends:false,
    contracts:["OpenSha.Intercept.all_required","OpenSha.Intercept.empty_verdict"],boundary:"Every subscribed fact must hold on the original hit. A judgement with no card leaves the hit unchanged."},
  {id:"choice.payOr",operation:"payOr",reads:["hand","weapon","price","permissions","sequence"],writes:["selection","continuations"],suspends:true,
    contracts:["OpenSha.Intercept.bill_exact","OpenSha.Intercept.bill_unique","OpenSha.Intercept.bill_owned"],boundary:"Offer a private exact price to the recipient or execute the alternative after authenticating the pending damage."},
  {id:"damage.adjust",operation:"adjustHit",reads:["pendingDamage"],writes:["pendingDamage"],suspends:false,
    contracts:["OpenSha.Intercept.adjust_preserves"],boundary:"Add only the declared increment to the pending hit before the next interception stage."},
  {id:"card.discardSlot",operation:"discardSlot",reads:["equipment","receipt"],writes:["equipment","discard","transfers"],suspends:true,
    contracts:["OpenSha.Intercept.slot_charged"],boundary:"Only remove the current item in the declared slot after the required charge. Movement rules remain in force."},
  {id:"status.banMaterials",operation:"banMaterials",reads:["turn","recipient","paidColour","action","materials"],writes:["materialGate"],suspends:false,
    contracts:["OpenSha.Intercept.nonempty_gate","OpenSha.Intercept.mixed_allowed"],boundary:"Scope a matching-colour use or response ban to one target for the current turn. Compare every actual material."},
  {id:"choice.record",operation:"recordChoice",reads:["healthDeltas","transfers","eventSequence","turn"],writes:["receipts","continuations"],suspends:true,
    contracts:["OpenSha.EventProgram.other_living","OpenSha.EventProgram.source_excluded"],boundary:"The prompt binds an actual damage, discarded card or turn boundary. Revalidate actor and target on reply."},
  {id:"card.sampleOwned",operation:"sampleOwned",reads:["hand","equipment","permission","rng"],writes:["rng","selection"],suspends:false,
    contracts:["OpenSha.Challenge.sample_owned","OpenSha.Challenge.empty_pool"],boundary:"Randomly choose one physical card from the target's current eligible hand and gear."},
  {id:"use.heldEquipment",operation:"useEquipment",reads:["selection","hand","equipment","permission"],writes:["events","use","transfers"],suspends:true,
    contracts:["OpenSha.EventProgram.use_authority"],boundary:"A newly held and revealed equipment card must pass ordinary use and replacement checks before commitment."},
  {id:"status.shield",operation:"shield",reads:["recipient","choice"],writes:["shield","edits"],suspends:false,
    contracts:["OpenSha.Status.qian_credit_exact","OpenSha.Status.qian_credit_wrong_amount"],boundary:"Credit one armor point to the selected seat with a matching status edit."},
  {id:"turn.schedule",operation:"schedule",reads:["owner","turn","recipient","living"],writes:["orders","receipts"],suspends:true,
    contracts:["OpenSha.EventProgram.no_early_return","OpenSha.EventProgram.expired_order"],boundary:"Bind an order to the current closing boundary and a later closing of its recipient. Death expires it."},
  {id:"hand.match",operation:"matchHand",reads:["hand","draw","discard","orders"],writes:["hand","draw","discard","transfers"],suspends:true,
    contracts:["OpenSha.EventProgram.match_excess","OpenSha.EventProgram.match_no_excess","OpenSha.EventProgram.match_cap"],boundary:"Recompute both hands at settlement. Draw only up to the cap. Discard only the true excess over the owner."},
  {id:"filter.afterCostRange",operation:"afterCostRange",reads:["equipment","price","living","modifiers"],writes:[],suspends:false,
    contracts:["OpenSha.Challenge.range_required"],boundary:"Range is recomputed after removing the proposed price from equipment."},
  {id:"filter.higherHp",operation:"higherHp",reads:["hp"],writes:[],suspends:false,
    contracts:["OpenSha.Challenge.higher_required"],boundary:"Compare the current HP of the two participants before commitment."},
  {id:"filter.comparable",operation:"comparable",reads:["hand","living","permission"],writes:[],suspends:false,
    contracts:["OpenSha.Challenge.peer_required","OpenSha.Challenge.unspent"],boundary:"Both participants must have a legal hand card and an unused quota."},
  {id:"choice.compareRanks",operation:"compareRanks",reads:["hand","rank","actor"],writes:["hand","events","discard","continuations"],suspends:true,
    contracts:["OpenSha.Challenge.tie_not_win","OpenSha.Challenge.win_iff","OpenSha.Challenge.sealed_owned"],boundary:"The second seat sees only its own hand. Reveal both committed cards before applying the selected outcome."},
  {id:"choice.chooseInRange",operation:"chooseInRange",reads:["living","equipment","modifiers"],writes:["continuations"],suspends:true,
    contracts:["OpenSha.Challenge.chosen_in_range"],boundary:"Re-evaluate the source seat's reach after both cards leave their hands."},
  {id:"relation.preventFrom",operation:"preventFrom",reads:["source","target","turn"],writes:["prevention","events"],suspends:false,
    contracts:["OpenSha.Challenge.ward_expiry","OpenSha.Challenge.foreign_source"],boundary:"A source-specific prevention relation expires at the end of that source's next turn."},
  {id:"card.discardRandom",operation:"discardRandom",reads:["hand","equipment","permission","rng"],writes:["rng","discard","events"],suspends:false,
    contracts:["OpenSha.Challenge.sample_owned","OpenSha.Challenge.empty_pool"],boundary:"Sample once from the current discardable set and record the generator transition."},
  {id:"guard.handBelow",operation:"ifHandBelow",reads:["hand","life","hp","maxHp"],writes:["continuations"],suspends:false,
    contracts:["OpenSha.EventProgram.below_iff"],boundary:"Measure a living bound recipient's hand after earlier draw effects and their nested windows settle."},
  {id:"status.turnOver",operation:"turnOver",reads:["owner","phase","choice","orientation"],writes:["orientation","edits"],suspends:false,
    contracts:["OpenSha.EventProgram.decline_quiet","OpenSha.EventProgram.draw_bound"],boundary:"A closing choice binds the observed draws and orientation edit to its exact owner and reply."},
  {id:"choice.giveUpTo",operation:"giveUpTo",reads:["hand","living","permission"],writes:["hand","events","continuations"],suspends:true,
    contracts:["OpenSha.EventProgram.gift_authority","OpenSha.EventProgram.gift_remaining"],boundary:"The owner selects one eligible physical card and another living seat. Each delivery consumes one unit."},
  {id:"history.count",operation:"countUse",reads:["phase","owner","sequence","use"],writes:["flags"],suspends:false,
    contracts:["OpenSha.UseHistory.record_twice","OpenSha.UseHistory.turn_end"],boundary:"Deduplicate by public event sequence or verify the count against the accepted command stream."},
  {id:"history.ordinal",operation:"onCount",reads:["flags","use"],writes:["flags"],suspends:false,
    contracts:["OpenSha.UseHistory.exhausted","OpenSha.UseHistory.advance_bounded"],boundary:"The counter advances once before a shared use is copied to targets."},
  {id:"history.close",operation:"atClose",reads:["flags","hp","maxHp"],writes:["flags"],suspends:true,
    contracts:["OpenSha.UseHistory.spent_close"],boundary:"An optional play-closing action consumes its recorded threshold at most once."},
  {id:"use.deny",operation:"denyResponse",reads:["use","flags"],writes:["use"],suspends:false,
    contracts:["OpenSha.UseHistory.denial_persists"],boundary:"The committed use carries its response policy through target fan-out."},
  {id:"use.damage",operation:"addUseDamage",reads:["use","flags"],writes:["use"],suspends:false,
    contracts:["OpenSha.UseHistory.bonus_monotone"],boundary:"Adds a nonnegative increment to the shared use before damage prevention."},
  {id:"range.history",operation:"reduceDistance",reads:["flags","range"],writes:[],suspends:false,
    contracts:["OpenSha.UseHistory.positive_range"],boundary:"Apply the turn-scoped distance credit after mounted distance and payment."},
  {id:"range.neighbors",operation:"allNear",reads:["living","range","equipment","costs"],writes:[],suspends:false,
    contracts:["OpenSha.UseHistory.near_all"],boundary:"Recompute distances for all other living seats after the proposed payment."},
  {id:"armor.bypass",operation:"ignoreArmor",reads:["range","target"],writes:[],suspends:false,
    contracts:["OpenSha.UseHistory.near_all"],boundary:"Bypass applies only to another living target under the bound proximity guard."},
  {id:"target.additional",operation:"moreTargets",reads:["range","baseTargets"],writes:[],suspends:false,
    contracts:["OpenSha.UseHistory.target_bound"],boundary:"The expanded target budget is capped at three before the select-target query."},
  {id:"card.draw",operation:"draw",reads:["deck","discard","life"],writes:["zones","rng","events"],suspends:true,
    contracts:["OpenSha.Unified.routing_conserves_card_count","OpenSha.Ruleset.Replay.check_sound"],boundary:"Native draw, shuffle, and resulting windows remain host obligations."},
  {id:"health.recover",operation:"heal",reads:["hp","maxHp","life"],writes:["hp","life","events"],suspends:true,
    contracts:["OpenSha.Health.run_preserves","OpenSha.Health.death_stable"],boundary:"Exact accepted health deltas; rescue and reactions are separate windows."},
  {id:"health.damage",operation:"damage",reads:["hp","status","rules"],writes:["hp","life","events"],suspends:true,
    contracts:["OpenSha.Health.single_preserves","OpenSha.Ruleset.Replay.callback_exact"],boundary:"Damage modifiers, prevention, and source meaning require their own contracts."},
  {id:"health.lose",operation:"loseHp",reads:["hp","life"],writes:["hp","life","events"],suspends:true,
    contracts:["OpenSha.Health.run_preserves"],boundary:"Direct HP loss is distinct from damage and does not invent damage triggers."},
  {id:"health.max",operation:"loseMaxHp",reads:["hp","maxHp","life"],writes:["hp","maxHp","life","events"],suspends:true,
    contracts:["OpenSha.Health.run_preserves"],boundary:"Only max-HP loss is expressible by this operation."},
  {id:"turn.extra",operation:"extraTurn",reads:["turn","life"],writes:["extraTurns"],suspends:true,
    contracts:["OpenSha.Schedule.insert_lifo","OpenSha.Schedule.forward"],boundary:"The existing host suppresses extra turns requested during an extra turn."},
  {id:"card.takeJudgement",operation:"takeJudgement",reads:["event","processing"],writes:["zones","events"],suspends:true,
    contracts:["OpenSha.Unified.routing_conserves_card_count"],boundary:"Only the current resolved judgement card, while still in processing."},
  {id:"mark.write",operation:"mark",reads:["ruleMarks"],writes:["ruleMarks"],suspends:false,
    contracts:["OpenSha.Ruleset.once_in_turn"],boundary:"Owner-scoped Boolean mark with the current rule ID, reset by the host turn boundary."},
  {id:"event.announce",operation:"announce",reads:["caption"],writes:["events"],suspends:false,
    contracts:["OpenSha.Ruleset.Replay.check_sound"],boundary:"Caption-only skill event; it does not grant a skill."},
  {id:"event.signal",operation:"signal",reads:["event","activeKeys"],writes:["continuations","journal"],suspends:true,
    contracts:["OpenSha.Ruleset.extension_safe","OpenSha.Ruleset.Replay.one_delivery"],boundary:"Closed signal namespace; active owner/rule keys cannot re-enter."},
  {id:"choice.request",operation:"ask",reads:["revision","owner"],writes:["prompt","continuations"],suspends:true,
    contracts:["OpenSha.Ruleset.Cursor.only_owner","OpenSha.Ruleset.Cursor.declined"],boundary:"Binary owner choice; card selection and simultaneous hidden choices are not included."},
  {id:"rule.modify",operation:"modifier",reads:["publicView","event"],writes:["queryResult"],suspends:false,
    contracts:["OpenSha.Ruleset.Modifiers.stays_inside","OpenSha.Ruleset.Modifiers.cannot_override_prohibition",
      "OpenSha.Ruleset.Modifiers.allowance_bounds","OpenSha.Ruleset.Modifiers.allowance_prohibition",
      "OpenSha.Ruleset.Modifiers.unlimited_has_no_sentinel"],boundary:"Enumerated pure queries and validated edits; an unlimited quota is distinct from every finite bound, and an explicit upper bound still applies."},
  {id:"card.viewAs",operation:"viewAs",reads:["skill","materialZone","printedFace","effectiveFace","turn","window"],
    writes:["materialAlternatives"],suspends:false,contracts:["OpenSha.Query.enabled_iff","OpenSha.Intent.view_as_owned"],
    boundary:"Only owned physical cards in declared zones. Payment, targeting and the actual response window are checked independently."},
  {id:"target.prohibit",operation:"prohibit",reads:["skill","effectiveFace","handCount"],writes:["targetVeto"],suspends:false,
    contracts:["OpenSha.Query.authority","OpenSha.Intent.empty_block","OpenSha.Kernel.slash_in_range"],
    boundary:"A veto cannot create a target. The payment projection determines remaining hand size."},
  {id:"target.range",operation:"unlimitedRange",reads:["skill","effectiveFace"],writes:["rangeBase"],suspends:false,
    contracts:["OpenSha.Query.missing_fact","OpenSha.Query.authority"],boundary:"Overrides the base distance check before explicit prohibitions."},
  {id:"response.count",operation:"responseCount",reads:["skill","request"],writes:["requiredResponses"],suspends:false,
    contracts:["OpenSha.Query.response_bounded","OpenSha.Query.authority"],boundary:"Maximum of applicable counts, followed by equipment and temporary modifiers."},
  {id:"health.bonus",operation:"recoveryBonus",reads:["skill","role","visibleFaction","source"],writes:["recoveryAmount"],suspends:false,
    contracts:["OpenSha.Query.enabled_iff","OpenSha.Health.run_preserves"],boundary:"Recovery bonus before the health cap, with no access to a concealed faction."},
  {id:"judgement.replace",operation:"retrial",reads:["skill","materialZone","effectiveFace","processing"],writes:["replacementCandidates"],suspends:false,
    contracts:["OpenSha.Query.authority","OpenSha.Query.missing_fact","OpenSha.Routing.no_double_spend"],boundary:"The replacement and original cards are checked against separate zone receipts."},
  {id:"response.recruit",operation:"recruit",reads:["skill","role","demand","visibleFaction","life"],writes:["responseOrder"],suspends:false,
    contracts:["OpenSha.Query.authority","OpenSha.Intent.recruit_has_helper"],boundary:"Eligible ordered providers only. Their replies still require valid payment and the active window."},
  {id:"turn.skipPhase",operation:"skipPhase",reads:["skill","phase","flags"],writes:["skipPermission"],suspends:false,
    contracts:["OpenSha.Query.authority","OpenSha.Frame.used_cannot_skip"],boundary:"Permission to offer a phase skip. Overflow and the owner choice are checked separately."},
  {id:"choice.confirm",operation:"confirmAction",reads:["revision","owner","flags"],writes:["prompt","continuations"],suspends:true,
    contracts:["OpenSha.ActionProgram.private_step_no_payment","OpenSha.ActionProgram.completed_no_choice"],boundary:"Opening and cancellation are private. The command stream reconstructs confirmation."},
  {id:"choice.cards",operation:"selectCards",reads:["owner","zones","selected","permissions"],writes:["prompt","continuations"],suspends:true,
    contracts:["OpenSha.ActionProgram.complete_cost","OpenSha.ActionProgram.no_stale_card","OpenSha.ActionProgram.strictly_extends"],boundary:"The ordered subset is checked against the fresh eligible pool."},
  {id:"choice.targets",operation:"selectTargets",reads:["owner","life","predicate","selected"],writes:["prompt","continuations"],suspends:true,
    contracts:["OpenSha.ActionProgram.complete_cost","OpenSha.ActionProgram.strictly_extends"],boundary:"A bound on distinct seats with a host-provided candidate relation."},
  {id:"cost.discard",operation:"payCards",reads:["owner","zones","selected"],writes:["zones","events"],suspends:true,
    contracts:["OpenSha.ActionProgram.payment_order","OpenSha.Routing.no_double_spend"],boundary:"Complete ordered price from hand and equipment before reactions."},
  {id:"cost.give",operation:"giftCards",reads:["owner","target","hand","permissions"],writes:["zones","events"],suspends:true,
    contracts:["OpenSha.ActionProgram.payment_order","OpenSha.Routing.run_iff"],boundary:"Whole selected price to recipient hand. Later gain windows remain separate."},
  {id:"cost.store",operation:"store",reads:["owner","treasure","hand"],writes:["zones","events"],suspends:true,
    contracts:["OpenSha.ActionProgram.payment_order","OpenSha.Routing.first_move"],boundary:"A single stored card before any treasure transfer."},
  {id:"response.duel",operation:"duel",reads:["participants","responseCount"],writes:["continuations"],suspends:true,
    contracts:["OpenSha.Query.response_bounded"],boundary:"Source and target are bound before entering the ordinary duel window."},
  {id:"history.threshold",operation:"progress",reads:["flags","selected"],writes:["flags","continuations"],suspends:false,
    contracts:["OpenSha.ActionProgram.progress_capped","OpenSha.ActionProgram.no_double_reward"],boundary:"The threshold branch runs only on the first crossing."},
  {id:"choice.suit",operation:"chooseSuit",reads:["participants","revision"],writes:["prompt","continuations"],suspends:true,
    contracts:["OpenSha.ActionProgram.suit_owned","OpenSha.ActionProgram.completed_no_choice"],boundary:"Four alternatives offered to the declared participant."},
  {id:"card.sample",operation:"sampleHand",reads:["hand","rng"],writes:["rng","sampledCard"],suspends:false,
    contracts:["OpenSha.ActionProgram.suit_owned"],boundary:"Membership in the sampled hand. RNG distribution is a separate obligation."},
  {id:"card.move",operation:"moveCard",reads:["sampledCard","owner","target"],writes:["zones","events"],suspends:true,
    contracts:["OpenSha.ActionProgram.suit_owned","OpenSha.Routing.no_double_spend"],boundary:"An owned sample enters the destination hand with ordinary triggers."},
  {id:"card.reveal",operation:"revealCard",reads:["sampledCard","owner"],writes:["events"],suspends:false,
    contracts:["OpenSha.ActionProgram.suit_owned"],boundary:"Reveals a held sample. Public event visibility is a host obligation."},
  {id:"card.compareSuit",operation:"differentSuit",reads:["sampledCard","answer"],writes:["continuations"],suspends:false,
    contracts:["OpenSha.ActionProgram.answer_bounded"],boundary:"Only a bound, valid suit can be compared after a choice."},
  {id:"choice.offer",operation:"choose",reads:["owner","event","zones","permissions"],writes:["prompt","continuations"],suspends:true,
    contracts:["OpenSha.EventProgram.bundled","OpenSha.EventProgram.listener_iff"],boundary:"A participant chooses a bounded alternative. The host filters legal material and target candidates."},
  {id:"card.claim",operation:"claim",reads:["processing","eventMaterials"],writes:["zones","events"],suspends:true,
    contracts:["OpenSha.EventProgram.requires_materials","OpenSha.Routing.no_double_spend"],boundary:"Only physical cards still in the processing zone."},
  {id:"card.take",operation:"take",reads:["zones","target","permissions"],writes:["zones","rng","events"],suspends:true,
    contracts:["OpenSha.EventProgram.requires_source","OpenSha.Routing.run_iff"],boundary:"A public card or an opaque hand pick is rechecked on delivery."},
  {id:"card.arrangeTop",operation:"arrangeTop",reads:["deck","livingSeats"],writes:["processing","deck","prompt","events"],suspends:true,
    contracts:["OpenSha.Routing.run_iff","OpenSha.Routing.no_double_spend"],boundary:"Every remaining card is placed once, on top or on the bottom."},
  {id:"judgement.resolve",operation:"judge",reads:["deck","retrialRules","effectiveSuit"],writes:["processing","events","continuations"],suspends:true,
    contracts:["OpenSha.EventProgram.outcome_matches","OpenSha.EventProgram.outcome_miss"],boundary:"A declared suit branch runs after the replacement round. First claims precede settlement."},
  {id:"history.damageBonus",operation:"turnBonus",reads:["turn","flags","shape"],writes:["flags","damageAdjustment"],suspends:false,
    contracts:["OpenSha.EventProgram.no_bonus_without_marks","OpenSha.EventProgram.bonus_insensitive_to_duplicate"],boundary:"Only marked, declared face classes have a bonus. Clearing turn flags removes the bonus."},
  {id:"card.distribute",operation:"distribute",reads:["deck","livingSeats"],writes:["processing","zones","prompt","continuations"],suspends:true,
    contracts:["OpenSha.Routing.no_double_spend","OpenSha.Routing.run_iff"],boundary:"Deal a bounded number to processing and grant one physical card per response."},
  {id:"flow.perPoint",operation:"nextPoint",reads:["remainingPoints"],writes:["continuations"],suspends:true,
    contracts:["OpenSha.EventProgram.point_decreases"],boundary:"Every additional iteration consumes exactly one remaining damage point."},
  {id:"flow.repeatJudgement",operation:"again",reads:["judgement","processing"],writes:["continuations"],suspends:true,
    contracts:["OpenSha.EventProgram.outcome_matches","OpenSha.EventProgram.outcome_miss"],boundary:"A permitted continuation requires a judgement branch that claimed a material. Availability of the next judgement is a host obligation."},
  {id:"response.strike",operation:"resolveStrike",reads:["attack","judgement"],writes:["continuations"],suspends:true,
    contracts:["OpenSha.EventProgram.outcome_matches","OpenSha.EventProgram.outcome_miss"],boundary:"Resume a bound attack either directly at hit or at the ordinary response window."},
  {id:"target.redirect",operation:"resumeUse",reads:["incomingUse","price","target","reach"],writes:["continuations"],suspends:true,
    contracts:["OpenSha.EventProgram.bundled","OpenSha.Routing.no_double_spend"],boundary:"Resume one incoming use with the original or selected target. A new target requires a paid, reachable card-seat pair."},
];
export const atomicCapabilities:readonly Capability[]=Object.freeze(definitions.map(row=>Object.freeze({
  ...row,reads:Object.freeze(row.reads),writes:Object.freeze(row.writes),contracts:Object.freeze(row.contracts),
})));

const operations=new Map(atomicCapabilities.map(row=>[row.operation,row]));
export function operationName(operation:Operation):OperationName {
  return typeof operation==="string" ? operation : Object.keys(operation)[0] as OperationName;
}

export function capabilityFor(operation:Operation):Capability {
  const capability=operations.get(operationName(operation));
  if (!capability) throw new Error("Unknown atomic operation");
  return capability;
}

export function programCapabilities(body:Program):string[] {
  const result=new Set<string>();
  const visit=(program:Program)=>{
    if (program==="skip") return;
    if ("act" in program) {result.add(capabilityFor(program.act.effect).id);return;}
    if ("seq" in program) {visit(program.seq.first);visit(program.seq.rest);return;}
    if ("ask" in program) {result.add("choice.request");visit(program.ask.yes);visit(program.ask.no);return;}
    visit(program.branch.yes);visit(program.branch.no);
  };
  visit(body);
  return [...result].sort();
}

export function ruleCapabilities(rule:Rule):string[] {
  return rule.replace===null ? programCapabilities(rule.body) : ["rule.modify"];
}
