import type { QueryPoint } from "../skill-dsl/queries.ts";
import type { Operation, Program, Rule } from "../ruleset/language.ts";

export type OperationName = "draw"|"heal"|"damage"|"loseHp"|"loseMaxHp"|
  "extraTurn"|"takeJudgement"|"mark"|"announce"|"signal";

export type ActionCapability = "confirmAction"|"selectCards"|"selectTargets"|"payCards"|"giftCards"|"store"|
  "duel"|"progress"|"chooseSuit"|"sampleHand"|"moveCard"|"revealCard"|"differentSuit";

export type Capability = Readonly<{
  id:string;
  operation:OperationName|"ask"|"modifier"|QueryPoint|ActionCapability;
  reads:readonly string[];
  writes:readonly string[];
  suspends:boolean;
  contracts:readonly string[];
  boundary:string;
}>;

const definitions:Capability[]=[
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
