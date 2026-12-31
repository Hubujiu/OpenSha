# Unified ability contracts and verification scope

The unified compiler lowers source programs into the existing closed
`Ruleset.Program` language. The interpreter and the existing health, movement,
usage and response kernels remain the executable path. No native callback is
admitted as an authored operation.

## Machine-checked statements

| Module | Contract |
| --- | --- |
| [EffectAuthority and EffectPort](../docs/unified/effect-contracts.md) | Exact scope, installation and signed address bounds for the stable projection of every registered kind. Authorization holds throughout a successful transaction, even for jobs cancelled before execution. |
| [IdentityPool](../docs/unified/identity-layouts.md) `admitted_selection`, `promoted_opening`, `run_sound`, `wire_unique` | A valid draft selects five distinct authorized versions. Promoting a version preserves the roster as a permutation and preserves roles, opening deck and rule precedence. Accepted scene IDs determine the edition and complete ordered roster. |
| [Training](../docs/unified/hero-core.md) `authority`, `original`, `unique_names`, `limited_owners` | Each licensed limited receipt requires the original printed ability and any captain authority. Both the bench labels and each initial limited owner are unique. |
| `EffectStack.nested_lifo`, `no_mint`, `late_rollback` | Indexed insertion preserves suspended reactions. Delivered plus pending multiplicity is bounded by initial and issued work, for every predicate. A rejected suffix restores the initial candidate. |
| `EffectSettlement.check_refines`, `check_rollback` | Up to ten seats. Late eligibility decisions for direct card actions yield a legal routing ledger or an unchanged snapshot with no receipts. Life updates are external inputs. |
| `EffectRefinement.report`, `resume` | Erasing life updates and reversing the pending representation maps each accepted physical run to the same abstract deliveries. Rechecking a suspended candidate preserves the original transaction boundary. |
| `EffectTrace.checkpoint_equivalence`, `replay_equivalence`, `all_steps` | Erasing the intermediate stack observations yields exactly the P2 port result. Every successful report has one checkpoint per submitted edit. |
| `Quantities.Expr.affine`, `fixed_independent`, `lower_sound` | For scoped expressions accepted by the lowering pass, the operand evaluates to the source amount. Constant bases are independent of the measured value. |
| `Kernel.aligned_answer`, `answer_once` | Each suspended rule window consumes the answer for its current owner and program. No second answer can occur in the same submission. |
| `Kernel.selected_costs`, `Reaction.selected_use`, `settling_preserves` | A selected follow-up uses the actor's hand-to-processing movements. A still settling parent survives the audited interruption. |
| `SourcePrograms.first_match`, `first_living`, `omit_living` | After lexical substitution, source cases select the first matching body. Removing a redundant life test preserves the entire process for life-entailing guards. |
| `SourcePrograms.invoke_semantics`, `scale_semantics` | Declining an invocation produces no command. A successful scaled lookup yields one action at the clamped amount or skips at zero. |
| `Mission.one_step`, `earned`, `terminal_once` | Given predicate results and a valid sequence prefix, each owner advances at most one sequential milestone per opening. A terminal mark blocks later rewards. |
| `Mission.credit_from_guards`, `next_prefix` | For a sequence with distinct step IDs, predecessor checks implement the frontier from the empty initial state. Exact receipts preserve the prefix after every opening. |
| `Frame.draft_unmarked`, `Kernel.audited_mark_iff`, `Ruleset.Replay.check_marks` | The draft starts and stays empty of rule evidence. The match-long mark projection is reconstructed from owner-scoped writes in both identity transitions and self-contained journals. |
| `OpenSha.Unified.join_semantics` | Removing a leading or trailing `skip` from a sequence preserves the full interactive `Process`, including its notes and both response branches. |
| `sequence_semantics`, `repeat_semantics` | Sequence and finite repetition have the same semantics as serial evaluation of the corresponding program list, for arbitrary hosts, child dispatchers and initial states. |
| `health_preserves`, `no_revival` | A permitted health ledger preserves `Health.Valid`; an already dead patient cannot accept further ordinary health deltas. These reuse the concrete health model, not a new health implementation. |
| `routing_conserves_card_count` | A successful routing ledger preserves the size of the card-indexed position array. The existing routing legality predicate also checks the actual source location and permitted destination. |
| `routing_no_double_spend` | Two immediately repeated identical source/destination receipts are rejected. Moving a card away and legitimately back is a different history and is not prohibited by this theorem. |
| `turn_budget` | The existing usage ledger accounts for the once-per-turn drink and its bonus, with the documented explicit unlimited-attack mode. |
| `stale_reply` | A reply with a different serial is rejected by `Ruleset.Cursor.move`. |
| `compiled_program_preserves`, `all_replies_preserve` | Arbitrary closed programs and input sequences preserve an invariant **provided the host primitives preserve that invariant**. The premise is explicit. |
| `OpenSha.UnifiedLowering` | Concrete lowering fixes mark ownership and signal namespace, attributes damage to the rule owner, rejects a missing target for a draw, requires a current judgement card and suppresses recursive extra turns. |
| `Ruleset.Modifiers.finite_allowance`, `allowance_bounds` | Finite quotas use the existing ordered numeric modifier semantics and remain between 0 and 65535. |
| `Ruleset.Modifiers.unlimited_has_no_sentinel`, `allowance_requires_bound` | Unlimited use is `none`/`null`; additions and lower bounds alone cannot turn it into a finite stand-in. |
| `Ruleset.Modifiers.allowance_prohibition` | A strongest `fix 0` forces a zero quota even with an unlimited grant and an arbitrary suffix of weaker edits. |
| `Intent.ordinary_quota`, `Intent.unlimited_quota` | A finite ordinary slash allowance requires the used count to be strictly below its bound; an unbounded allowance does not perform a finite comparison. Separate material, target, range and use gates still apply. |

All declarations are checked with Lean 4.19.0 and the standard library. The
verification driver imports the actual capability registry, emits `#check` and
`#print axioms` for every referenced contract, and audits the transitive axiom
dependencies of the referenced and new unified theorems. Only `propext`, `Classical.choice`
and `Quot.sound` are accepted. A stale theorem name or an admitted proof fails
the gate.

The composition theorem's host premise does not establish the wording of a
particular hero's rules, correctness of a new native primitive, every renderer
behavior, or all interactions among legacy native hero implementations. A
well-typed composition can still encode the wrong intended skill. Such content
must not be promoted merely because the generic invariant theorem exists.

## Concrete host and immediate settlement

`OpenSha.UnifiedHost.interpret` executes the lowered plans on the concrete
`Ruleset.Arena.Board`. For any library, title function, view of that board,
signal, key and source operation, `compatible` equates the complete board and
the ordered child signals with the independent Arena operation. The
`eval_compatible`, `dispatch_compatible` and `all_windows` theorems preserve
the interactive process, including nested dispatches and both replies.
`primitives_safe` discharges the host premise for `Arena.Safe n m`.
`program_safe` carries the invariant through the entire tree.
`replies_safe` covers arbitrary input lists and bounds the sum of the serial
and the remaining height by the initial height. These statements concern this
board and its semantics. Production TS uses richer state and separate ledgers.

`UnifiedTransfer.exact` proves that projecting a lowered plan gives
`Transfer.exactResult` on every public view, including missing seats, empty
stock, already claimed cards and duplicate marks. `deferred_iff` fixes the
boundary at which nested resolution takes responsibility.
`Ruleset.Replay.expected_exact` links the executable replay check to that
specification. The live bus computes a second prediction from the authored
operation. It compares the complete immediate public result before post-effect
callbacks run. A fork replaces the pending frame on its own stack, leaving the
parent and all siblings intact. Damage and lethal debits can open windows
whose final outcomes require the separate ledgers.

## Independent runtime comparisons

Run:

```sh
node tools/verify-unified-dsl.mjs --check
node tools/verify-effect-port.mjs
node tools/verify-effect-settlement.mjs
node tools/verify-quantities.mjs
node tools/verify-mission-runtime.mjs
node tools/verify-effect-runtime.mjs
node tools/verify-unified-tla.mjs
```

The [additional runtime checks](../docs/unified/runtime-conformance.md) require a current rules binary from `node tools/verify.mjs --kernel-only`. They compare production port edits, physical transfers, quantity programs, mission receipts and parked answers against separate Lean interpreters. The proof job binds the TLC stack sample to the bytes observed by the port checker. Standalone TLC regenerates the sample.

After comparing every response, the DSL driver checks each domain's ordered
input and result digest and the number of accepted and rejected inputs
against [the reviewed corpus](../docs/unified/observations.json). For an
intentional update use `--write` and inspect the per-domain changes. The
same comparison with Lean is required for both modes.

The first command builds the Lean modules and runs the independent JSON
reference in `UnifiedChecks.lean`. It compares the actual TypeScript
`nextVitals`, `nextUsage`, `compileProgram`, `lowerOperation`, `cardAllowance`,
`validIntent` and `extended` functions.
The Lean compiler reads the original v2 source JSON independently; it does not
consume TypeScript's compiled result as its expected output. Cases cover
`batch`, zero and nonzero `repeat`, `all`, `any`, `not`, binary choice, explicit
seat enumeration and nested lexical rebinding of `target`.

Quota observations cover ordered pairs of setters, additions, floors, ceilings
and fixed bounds with ordinary and unlimited sources, including absent,
silenced, dead and other-seat skill owners. The separate intent observations
feed projected frame/command JSON to Lean's `Intent.check` and debit-mode
selection: ordinary and weapon payments, 70,000 prior uses, explicit zero and
two-use caps, an unlimited-use prohibition, and the existing phase reduction.

Movement comparisons use real game transitions and their physical ledgers.
Changed sources and duplicate receipts must fail independently. Response cases
go through actual `trySubmit`, verify that rejection retains the original
match, reject duplicate submission, and reconstruct accepted results with
`encode`/`restore`.

This gate checks a reproducible finite collection of inputs. It does not prove
the TypeScript compiler correct for all JavaScript values, prove the whole
native host refines Lean, or establish the correctness of every admitted hero.
Reports record the domain counts in
`.nsh/ci/reports/unified/differential.json`, with the axiom audit alongside.

## Unlimited-use source and finite restrictions

The migrated 咆哮 is rule 9 in the v2 source library. It binds to the active
public skill name and grants `@unlimitedUse` only to its owner for the canonical
slash face. Normal, fire and thunder slashes still share their usage pool.
There is no 咆哮-specific branch in the product quota or identity intent path.
Training uses the same dynamic public skill snapshot, so hiding, suppression,
withholding, receiving and returning the skill affect the next query.

`@unlimitedUse` is a binary pure query. Its input can include an existing
equipment or training grant; an explicit higher-priority `fix 0` can revoke
that grant. The numeric `@cardUsable` query then narrows the allowance:

- Without an unlimited grant, the existing finite modifier computation applies.
- With a grant, additions and floors preserve the unbounded case.
- A setter supplies a finite base; additions and all ordered cuts then apply.
- A ceiling or fixed bound supplies a finite upper bound even without a setter.
- A stronger cut remains protected from every weaker edit. A strongest zero
  cap prohibits use. Payment, range and target restrictions remain separate.

The numeric query's `amount` is the ordinary finite allowance, never an
infinity sentinel. Consumed equipment is removed before both queries collect
its passive bindings. This changes the stock rule dictionary and the meaning
of old custom rules that relied on a sentinel-valued query input. Save
compatibility must therefore use the separately reviewed exact stock upgrade;
unknown or custom old rule signatures cannot be treated as equivalent.

`tests/unlimited-quota.test.ts` checks the migrated source and its removal,
hard prohibition, numerical caps, physical equipment costs and dynamic
training membership. Existing permission, kernel and seizure tests exercise
the surrounding command boundary and actual skill transfer. These are finite
regressions alongside the Lean contracts, not a universal proof of all native
training interactions.

## Selection and payment

`OpenSha.ActionProgram` proves that every confirmed selection consists of a
distinct owned set in the declared cost interval and the exact number of
distinct seats. A removed card invalidates that selection. Adding an option
strictly grows it, and the capped progress counter cannot award the same
threshold twice. The menu theorem is parameterized by an eligible pool and
seat relation. `Intent` supplies the public-frame observations.

`ActionReplay` reconstructs the private cursor from accepted menu offsets.
It checks no payment on private menu steps, exact order and destination on
commit, and the responding player and sampled card when a suit is requested.
It permits an unfinished prefix at a live prompt only. Eight negative controls
vary legal offsets without changing any frame. The proof concerns ordered
receipts, ownership, and threshold logic. Subsequent nested reactions and
the distribution of sampled hand cards have separate obligations.

## Event programs

`EventProgram` proves that delivered triggers have the declared authority
and timing, with a live source or resolving materials when required. Ordered
one- and two-element selections drawn from a distinct pool have the requested
size and cannot repeat an entry. Additional per-damage windows consume one
point. Damage bonuses need a current flag and duplicate flags cannot amplify
them. The judgement table distinguishes positive and negative branches and
claims before settlement. Independent differential checks exercise every
declared judgement block and every invalid offset up to the end of each block.

These local contracts do not prove the semantics of all the surrounding card
or damage reactions. In particular, the per-point termination measure is
separate from the optional repetition of a successful card judgement.

A closing choice carries a registered replay witness. The checker verifies
the exact active version, phase, number of legal replies, bounded draw supply
and required orientation edits. A negative answer must leave both ledgers
quiet. Judgment subscriptions may additionally require an unclaimed card.
Optional distributions consume one card per reply and bind another living
recipient. The reference checks hand-major menu order, remaining capacity
and the post-draw hand threshold. The host supplies the eligible hand after
checking its card permissions.

## Scoped history

`UseHistory` separates the ordinal of a committed use, a public event
sequence and a full turn tally. The ordinal changes only before fan-out to
targets. There are proofs of the bound, exhaustion, preservation of a prior
response denial and nondecreasing damage. The sequence proof shows that
recording the same event twice has the same result as recording it once.
Spending a closing threshold makes that threshold unavailable.

The kernel recomputes each subscribed turn tally from command kind, owner,
response demand, forced plays and accepted follow-up choices. A turn change
resets the tally. Both command validators consume the declared range credit
and target expansion. Differential cases include full and partial thresholds,
foreign flags, spent flags, distance after payment and empty neighborhoods.
The host still supplies the public event stream and the timing of fan-out.

## Private comparison and paid alternatives

The checked plan contains price alternatives, seat filters, a quota scope
and branches over the result. `Challenge.lean` proves compulsory eligibility
facts, ownership of sealed hand cards, the tie rule, reach, ward expiry
and membership of a sampled discard. `ChallengeReplay.lean` reconstructs
the payment channel from accepted indices and projected zones. It checks
the private prompts, ordered charges, injury target or intervention, and
final absence of pending choices. A lethal HP cost may suspend for rescue.
The processing channels retain their explicit private and transfer
certificates. All three use rank modifiers at the correct actor.
The executable contracts cover the installed programs. The theorem for
private-step preservation depends on the full frame comparison. It does
not assert that every possible host callback preserves private state.

## Choices backed by event records

The event book encodes a witness type, the seat relation, the pool and a
sequence of instructions. Selection is scoped to a specific record. The
equipment permission theorem requires ownership, disclosure, the matching
equipment kind, a live user, a replaceable or free slot and permission.
The seat theorem excludes the originating seat when required. Delayed
hand matching checks the original turn before it can settle on a later
recipient turn. Its draw branch is bounded both by the owner and by the
declared cap. The excess branch uses the full difference. The host supplies
the authenticated event and physical zones. The replay checks the installed
book against those records and compares the projected result.

## Distance, damage and turn restrictions

`Intercept.lean` proves the distance floor and upper bound, price size,
ownership and uniqueness, source and target preservation under a damage
increment, and exclusion of empty or mixed-colour payments from a colour
ban. The generated table has unique identities and no refusal branch that
discards a weapon. The executable checker rebuilds the recipient's private
choices by accepted indices. A pending selection cannot charge a card or
change public flags. Confirmation checks the ordered movement prefix,
including the weapon. The trial checker follows physical judgement cards
through replacement and compares the final suit with the debit. A complete
game cannot leave either selection pending.

The interruption field in older traces records source, recipient and
amount. It does not authenticate every guard of the triggering Slash or
expose fire and armour bypass. The final hit check accepts only the normal
value or an adjustment possible with the actual armour. The engine also
checks the live use frame and trigger conditions. The mixed-game regression
compares the old projection, offered options and encoded commands.

## Payment and response clauses

`OfferBook.lean` contains the checked content declarations for six skills.
`OfferSpec.lean` proves priority of the first matching clause, membership
of a forced payment, exclusion of all paid card families, privacy of the
inspection function, phase limits and the directed distance scope.
`OfferPayment.lean` derives both charged-card menus from the active
program and discard permissions. It binds a selected answer to the
physical payment, including an installed treasure's stored cards.
Suspension preserves the receipt. The first matching clause determines
the damage proposal or the beneficiary and amount of a checked draw
interval. `OfferReplay.lean` reconstructs each prompt, binds its index
to the selected seat or card and checks the following ledger.
The comparison covers 192 clause selections, all 1,364 combinations of
zero to four card families and one reply, 384 inspection inputs, 1,944
card eligibility checks and both end-phase settlement clauses.

A compulsory answer carries the selected attack through the target
choice. Both sides recompute every discardable card, including equipment.
The locked attack must agree with the program window and clear on exit.
A family mismatch allows only a card from an unspent family. A decline
selects the program's operations for healing, flipping and drawing.
`rules offers` checks every alternative index against the original
transition. The six programs retain their full-match and prefix tests.

`Distribution.lean` checks ordinary deck moves and reshuffles in each
recorded interval. Its suffix theorem covers the unvisited seats after
interruption. Later turn draws cannot certify an earlier declined offer.
The source and destination checks still rely on the independent whole
ledger validator. Ten legal index substitutions exercise both verifiers.

## Multi-seat selection and rank history

`SetSpec.lean` covers ordered membership, distinct resources, a price
determined by lost health, the rank remainder bound, independent divisor
and multiple conditions, the color of a charged price and return count.
`SetReplay.lean` reconstructs each selection from the authorized index and
available pool. It checks motionless cancellation, the paid prefix, ordered
draws, release and face-up edits, healing, search settlement, repayment and
the next rank. A gain listener can interrupt a multi-seat draw. In that
case the first draw must run synchronously. The distribution certificate
then binds the remaining recipients and their individual payments. Six valid-index substitutions
in a real game cover the other seat's offer, both repayments, card selection,
seat selection and confirmation. The independent comparison adds 8,640
menus, 210 seating orders, 450 rank relations and 1,521 rank sums.

## Physical responses and gifts

`Transfer.lean` proves radius bounds, exclusion of the original targets for
external recipients, material provenance, ownership of banned cards, quota
growth and single consumption of a damage increment. `TransferReplay.lean`
checks the effective face, payment materials, choice authority, physical
destinations and follow-up charges. It establishes that a gift payment
requires an accepted offer and that every admitted opening satisfies the
window predicate. `TransferBook.lean` checks distinct programs, skill keys and
version-stage pairs. The independent evaluators compare 1,280 radius and
2,592 allocation observations. Seed 10141 exercises an accepted self-target
offer followed by attack settlement and another draw in the same command.

## Scheduling model

The [TLA+ model](tla/README.md) covers the bounded scheduler abstraction and
records its bounds, fairness assumptions and source/configuration hashes. It
must pass safety and liveness checks and find the expected counterexamples
when serial authentication or active-key exclusion is removed. The full
runtime's refinement into that model remains a separate obligation; passing
TLC is not used as a substitute for the independent runtime gate.

## Attached cards and granted actions

`FieldSpec.lean` proves the exact scope of evasion, selection ownership and
distinctness, addition and removal of one attachment, saturated allowance,
per-card bonuses, a strict hand comparison, prerequisites and the once per
phase grant. Equal matching requires disjoint original cards from both zones.
`FieldBook.lean` is built from the validated declarations with unique source
and grant keys. `FieldReplay.lean` reconstructs the ordered private menus,
including the card, board target and price of a granted action. Intermediate
selections require a neutral transition. A committed action must explain the
actual transfer endpoints, recipient of a synchronous draw and the cost of
awakening. Eighteen substitutions of another in-range command exercise both
the runtime and the independent checker. The finite differential covers 2,100
budget cases, 1,120 thresholds and grants, and 4,500 exchange cases. The host
remains responsible for scheduling the original evasion and damage notifications.

## Physical gifts and compulsory returns

`GiftSpec.lean` relates the finite set of reachable sums to physical
sublists. Each displayed card must extend the selected prefix to an exact
payment. Other contracts cover initial draws, allowance, private targets,
eligible faces, the distinct refill bound, discard ownership and physical
use. `GiftAction.lean` checks printed activation, recipient limits,
permission-filtered prices, the original inspected hand, and the complete
ordered menu at each step. The transfer consumes exactly the chosen ids.
The next decision records whether a refill was accepted, including a
zero-card draw. The older producer recorded only the action index.
`ReplayWire.lean` reconstructs its receipt from the preceding authenticated
menu. A versioned trace must supply the receipt directly.

`GiftPhase.lean` reconstructs request menus and partial payments.
`Closing.lean` uses the same eligible donors and exact amount to enter
compulsory discard. Selecting a recipient, paying each card and discarding
each excess card consume the bound proved in `EndPlay.lean`. For a maximum
transfer of `n` cards, the extra budget is `1 + 2 * n`. The current
discard-entry plan gives one card and adds three steps.
A hidden hand contributes one opaque choice. Equipment is public. A loaded
treasure releases its cargo first. `GiftReplay.lean` removes a tracked card from the ledger on its
first departure or at the end of the recipient's next turn, including turns
crossed without an intervening decision. A draw requires a qualifying use
and an exact physical receipt to the owner. Replay checks membership of a
randomly obtained hand card. It does not prove uniform sampling.
Ten legal in-range substitutions and thirteen corrupted records exercise
the host and independent replay. Finite comparison includes 310 rank costs,
343 face comparisons, 32 reward conditions, 1,575 request cases and 809
payment bounds. A full game exercises another 62 in-range choices across
all three request stages, including the discard-phase payment.
Four archived policies cover 585 commands, 98 alternative action choices
and the same physical transitions through the historical decoder. The
differential also checks 21 accepted and 110 rejected action transitions.

`GiftReturn.lean` reconstructs the active seat's possible discards in
transfer order. They expire at turn end. Recasts and equipment replacements
are excluded. Every compulsory discard still in the pile must appear on
the menu once. The host records actual discard reasons at the event site.
For other payments the transfer trace proves a physical upper bound only.
It cannot distinguish every optional discard from another cost.

The receipt for an immediate printed use includes the physical card and
all targets in order. Replay enumerates legal target lists with
`Intent.check`, preserving the end phase and use restrictions while
waiving the attack count. Declining is distinct from using a card with no
targets. Differential checks cover all 162 printed cards in one position,
seven accepted recovery steps and 30 rejected changes. The archived
policies above supply 12 more alternative indices at the return and
immediate-use prompts.

## Scoped reactions and nested uses

`ReactionSpec.lean` proves the freshness guard, last-in first-out release,
zone visibility, link scope, effective branch index, target membership,
single cancellation and hand scope. The compiled data includes the original
target minimum, branch quantities and linked override. `ReactionReplay.lean`
checks the owner, ordered menu, cue, recipient, card route, health delta or
intervention, relation, expiry of declared restrictions and nested use stack.
The release check covers rescue and counter chains. Ordinary duel responses
do not open a use. The host still supplies the original trigger and damage
event, including the original targets before individual cancellations.
The 1,783 independent finite comparisons supplement the replay checks.

## Private records and retained gifts

`ReserveSpec.lean` establishes the comparison price and refill bound,
preservation of outer frames, the scope of opt-in inspection and the deposit
partition. `ReserveReplay.lean` proves that a declined choice gives no
authority for a following private menu. It also proves that later card
movements cannot clear a completed departure from the receiving seat.
The projection supplies the source, hit amount and current use. The verifier
reconstructs the menu and checks the chosen physical route, owner, public
cue, subsequent authorization, retained mode and per-turn suit exception.
Eight finite domains add 1,758 observations. The full command log is needed
to validate a private continuation across a cold restore.

## Recovery, grants and tagged payments

`ProgressSpec.lean` specifies the actual recovery window, insertion of a
unique beneficiary, living wounds, one-time growth, revocation, grants,
equipment departures and tagged payments. Theorems cover ownership and
distinctness of the materials, the masked secondary receipt and the
preparation threshold. `Intent.tagged_owner` also requires the skill to be
available to the paying actor at that instant.

`PaymentReplay.lean` keeps an ordered ledger of nonzero conversion counts
by seat and compiled program. An explicit play or reply must pay its
materials to processing in order, releasing stored cards first when a
treasure is spent. Only the corresponding seat's program advances. A
discount must name the declaration attached to that program. The first
activation requires a qualifying preparation tick at or above the
declared threshold. A later payment cannot reset it.

The historical decoder accepts a scalar pair only as a complete layout
across the entire transcript. A nonzero pair requires exactly one
conversion subscriber. Two older games cover 358 commands, including
plays, replies and a price change. The payment differential checks
eight accepted and 72 rejected transitions, including isolated tests
with two simultaneous subscriptions.

`ProgressReplay.lean` checks the menu, draw route, origin and transfer
indices. Its conservation equation credits each eligible departure once
and consumes one credit per completed equipment choice, including a pass.
When death or suppression changes within a command, the projected indices
are required to be an ordered subsequence of physical departures. The
finite differential adds 4,273 observations, including both sides of the
rescue in mixed seed 10328. The independent replay rejects nine alternative
menu indices and six changes to the reward record.

## Deferred comparison, equipment and target selection

`StagedSpec.lean` proves the rank cap, expiry conditions, decreasing slot
queue, resumption order, distance floor, encoding of primary and victim,
target bound and single reward. The interpreter obtains the bonus, price
offset, slot order, required distance and reward amount from the compiled
book. `PilotReplay` reconstructs the equipment queue, including cards held
through a weapon interrupt. The original restriction theorem for seed 324
uses the same turn boundary as the general contract.

Eight additional finite domains contribute 2,929 comparisons. The
`rules staged` command fully validates each original replay, then substitutes
every other in-range choice at the exact authenticated frame. The changed
step must fail the corresponding stage verifier. The TS checker independently
reconstructs candidate lists, payments, installation routes and reward
conditions. The checks compare the recorded settlement for each choice.
They do not assume a different choice would itself be illegal.

## Targeted attacks and sealed decisions

`StrikeSpec.lean` defines target membership, sealed reply indices,
matching counters, the one anonymous hand choice, suit accumulation,
bounded processing groups, damage increments and per-use expiry.
`StrikeBook.lean` is generated from the two installed clauses and checks
identity uniqueness, bounded plans and distinct public branch keys.

`StrikeReplay.lean` checks the private receipt against the actor, target,
program, ordered equipment, sealed choice, action and subsequent moves.
A suit must cite a physical card newly moved to processing or already
resolving. Locks retain the effective suits at acceptance and require the
matching use and target to clear. Reply validation uses the frozen suits,
including virtual cards paid with a single material. A successful draw is
checked against the leading draw transfers. A revealed group must enter
processing in order before its first discard. The independent zone replay
checks deck order and shuffles. Use identity and designation timing are
host observations. The finite tests do not prove that every possible
trigger is emitted by the host.

`rules strikes` authenticates each complete transcript and substitutes all
other in-range private answers at the same prefix. Four games exercise 41
such substitutions and eleven additional receipt corruptions. The TS
checker performs a separate reconstruction. The differential grid covers
320 target selections, four counter pairs, 128 material sets, 1,360
partial or full reveal groups and 20 weapon and name combinations.

## Sealed choices and subsequent physical costs

`DecisionSpec.lean` specifies a rectangular matrix. The reply indices are
independent of the secret row. A nonempty hidden hand always contributes
one anonymous source. The selected cell bounds the physical return price.
Draw debt is idempotent and consumption preserves every other seat.

`DecisionReplay.lean` reconstructs the menu, acting seat and allowable
continuations at each step. A damage cell binds the recipient, attribution,
amount, drawer and draw count at scheduling time. Intercepts, rescue and
draw replacement can still modify the later result. The verifier checks
ordered transfers for payments and reconciles pending and consumed draw
claims against turn, death, face-up and draw records. The host observes
the random hand sample. The proof requires hand membership and destination
but does not prove uniform randomness. Six matches reject 323 alternative
indices and fourteen additional receipt mutations in each checker.

`Roster.lean` verifies that every retained skill occurs in the installed
roster and proves membership after suppression. `SkillKinds.lean` is
generated from the reviewed list and proves uniqueness. This list is
cross-checked against available current classic rules as material arrives.

`Roster.grant_authority` characterizes every derived skill by its installed
`Field.unlocks` or `Progress.book` program, version and specific receipt.
A threshold receipt cannot authorize a growth grant or revoke its old key.
The converse holds for a growth receipt and a threshold grant.
`Roster.original_skills` keeps the printed loadout when neither was issued.
`Roster.proper_bearer` checks that the issuing version owns the source and
any revoked skill. The host links both program families before generating
the books. After the build, the verifier compares the entire Lean export
with those linked rows, including the program IDs. The isolated admission
build repeats both checks in its own copy of the catalog.

`Kernel.JournalLoadout.accepted` additionally requires the loadout check
for every observation in an accepted prefix or match. The ordered skills,
general, partner and suppression state are checked at event begin, query
and output, including observations where no rule subscribes. An event in
the previous turn must use the previous progression and suppression flags.
Seven omitted compulsory skills and a missing damage ticket are rejected
by both validators in the pair coverage suite.

## Private intervention prices and ordered declarations

`SequenceSpec.lean` proves round and event exclusion, helper eligibility,
payment bounds, distinct suits, rescue prerequisites, bounded history,
hand membership and the depth required for resumption. `SequenceReplay.lean`
tracks the recorded names and position across entries. It checks separate
material and target lists even when two options use the same physical
card. A pending rescue retains the owner, payer, patient, turn and stack
depth. The verifier checks the initial deck transfers, continuation,
partial private payment, discard route and effective suit test. A zero
price requires evidence that the helper has no eligible card.

The host supplies play events, the full declaration menu and the stack.
Lean checks their projections against the command, ledger, permission
queries and zone transfers. It does not derive every legal card target
from first principles. Additional isolated step comparisons exercise
an on-gain prompt and three permission denials without modifying the
identity roster. A separate test checks all alternative menu indices
in three complete matches. The optional ledger lives on `Frame` because
`Pilot` reaches the native small-object allocation limit on Lean 4.19.

## Ordered visits and discounted payments

`CollectionSpec.lean` proves that a visit cannot exceed its configured
bound or include the owner. It relates a reveal to a physical hand card,
proves the suit predicate, and proves loss of the exemption on departure
while retaining unrelated cards. The credit is monotone up to its cap.
The resulting price is bounded by ownership and the base amount and
vanishes when the base has been fully credited.

`CollectionReplay.lean` reads per-seat credits and exemptions from the
frame. It independently derives the remaining queue, first transfer,
draw count, price, paid cards and two family predicates. The attack menu
uses the existing intent distance and prohibition queries. The distance
grant in this book can only apply to ordinary and delayed tricks. The
existing `slash_in_range` theorem is unchanged. Each accepted step
requires exactly the expected number of ordered receipts. TS connects
them to the public event sequence and private menu. Lean checks the
projected evidence and does not reimplement the host event dispatcher.

## Phase prices and settlement

`PhaseCostSpec.lean` bounds ordered selections, proves membership and
uniqueness of skipped phases and relates overlap to the turn-over policy.
It proves eligibility, immediate target exclusion, cursor bounds and face
membership. The counter adds only this turn's applied damage and resets
at a turn boundary. Its threshold uses the current health value.

`PhaseCostReplay.lean` checks coverage of damage debits by unique victim
and index, including the turn and available source. The projected source
is a host witness. The checker rederives the eligible menu and requires
the exact receipt for each accepted choice. Two additional theorems
connect the status edits to `Status.step`, preserving shield values.
The TS projection checks receipts against skill and play events. The
four complete games exercise all 375 alternative command indices.

## Applied damage, claims and comparison

`DamageLedger.lean` checks complete coverage of health debits and proves
uniqueness of the target and change index from strict per-target order.
The same list supplies the turn total, material tickets, suit comparison
and redirection. The host matches the source, target, amount and turn to
actual damage events. Lean treats the source as a projected witness.

`ClaimSpec.lean` proves ticket id uniqueness below the exclusive index
bound of 1,024, removal of the spent ticket, preservation of independent
tickets and order of surviving materials. It bounds meter changes and
draw menus. Separate theorems verify whole-suit membership, the payment
comparison, living delegates, unchanged damage amount and source at
redirection, and the once-per-round lock. Later interceptors may modify
the final debit. `ClaimBook.lean` checks links between the price and
meter owner. `ClaimReplay.lean` verifies issued and consumed entries,
the menu, payment transfers, meter changes and the precise receipt.
The TS and Lean audits exercise all 162 alternative indices over 93
choices and reject another 19 mutations, including ticket reuse.

## Printed suits, discard payments and action limits

`SuitSpec.lean` proves distinctness, phase history, payment membership,
first and extra use eligibility, prohibition and the conditional orientation
and health debit. `SuitReplay.lean` checks the menu owner, exact candidate
order and answer, the physical transfer and the resulting announcement.
The kernel includes this check in its accepted transition. Status edit 9
requires the actual selected card and the declared trigger.

The replay removes the paid card from its holder, locks the printed suit
and checks prospective uses through the ordinary intent interpreter before
the HP debit runs. This includes target pairs for borrowing and ordered
spear materials. A refusal cannot add a reward. The suit window always
carries a nullable receipt, so deleting the field is a wire error. Tests
decode each positive control before rejecting each missing field. Three
games reject every one of 102 in-range menu substitutions and 30 typed
mutations at the precise revision.

## Paid judgments and orientation responses

`JudgmentSpec.lean` proves the shared trick category, inability to reuse
a paid family or an excluded seat, and preservation of program, owner,
target and payment through a replacement. The final test uses the judged
seat's effective suit. A failed test requires the exact turn-over edit.
`JudgmentReplay.lean` checks the source and destination of each revealed,
replaced and granted card, the menu ordering and each journal interval.

Orientation changes are reconstructed from status edits, including both
parts of a restoration. The listener filters by event kind and direction.
A ticket carries both the event sequence and the observing owner. Consuming
the pair removes that opportunity and preserves a different observer of
the same event. The accepted-step theorem accounts for the waiting list
by folding the actual results over previous and newly issued tickets.
The grant checks the deck and discard supply and exact recipient. A
decline consumes its ticket without a transfer. Five complete runs include
an all-decline policy. The negative controls cover forged programs, event
identity, repeated responses, changes of direction, altered transfer
slices and omission of each field on eight independently decodable frames.

## Discard reuse and virtual attacks

`DelaySpec.lean` defines the owner, origin, family, color, placement,
phase and damage predicates. Its proofs cover invalidation on removal,
unrelated-ticket preservation, the two hops of the same card, eligibility
and exact destination. `DelayReplay.lean` checks the selected index against
the reconstructed menu and folds choices over consecutive frames. The
discard pile route must satisfy `TrialDeck.run` and match a real selection.
The installed book proves the conversion code for the receipt-origin
theorem. The declaration is tied to the selected seat, including when the
trick leaves the table without entering a judgment zone.

A pending virtual attack carries the actor, seat, turn, card and stack
depth. The ledger filters applied damage by actor and turn within the
suspended continuation. It relies on the host to attribute damage to its
source. The result must agree with the running total, and the draw segment
must respect the available supply, recipient and exact movement count.
Both damage and expiry preclude a draw. Seed 10283 adds four terminal
counterexamples after a lethal rescue. All three nullable receipt fields
on the delayed-trick window are mandatory JSON keys. The kernel opening
predicate now requires empty delay, suit and judgment windows.

## Ordered searches of a physical pile

`StockSpec.lean` proves that a miss leaves the search state unchanged.
A hit chooses a member of the prescribed group, restores lifted cards
in reverse removal order and removes exactly one card. Induction over the
requests proves that the remaining pile is a subsequence of the original.
Payment for an equal exchange excludes treasure cargo from the count.
The replay independently reconstructs payment, search and delivery from
the pre-action pile and generator value. An accepted receipt has the
computed gains, RNG transition and exact movement prefix. When no further
movements follow, the resulting deck and RNG state must match as well.
The initial RNG input remains a host observation. These checks establish
the deterministic selection from it, without a distributional claim.

`StockReplay.lean` also checks lifetime spending, physical use of
the outstanding grant, the phase repeat limit and release of the
obligation on turn change. Tests substitute alternate legal prices and
change transfer order, RNG, payment, ownership, menu and repeat records.

## Nested responses to applied damage

`CounterSpec.lean` proves that the menu excludes missing sources and empty
payments, that an opaque hand does not identify its cards, and that the
second discard cannot repeat the first guard. `CounterReplay.lean` folds
the recorded steps over the pending stack and the applied health debits.
It authenticates the active owner, the selected branch, the payment and
the random draw. `Counter.only_top` requires the sequence at the top of
the stack. `Counter.ledger_bounded` proves that the number of pending
tickets plus unused new debits cannot increase. `Counter.pending_bounded`
derives the bound for an actual accepted command, including termination.
The damage ledger independently checks coverage of all health debits.

A follow-up compares hands at the indicated prefix of the transfer log.
The model trusts the host event journal for cue identities and checks its
correspondence at projection time. The scoped replay does not establish
the correctness of every source of damage or every random draw outside
this window.

## Completion of a single compulsory discard

`RefundSpec.lean` defines per-recipient availability, initial batch width and
the resulting debt. `Closing.refundFields` binds an active offer to the
effective loadout and the original obligation. `Refund.live_grant` derives
the exact active owner, program, unused credit and presence of the card in
the discard pile. `Refund.batch_identity` fixes the original obligation and
batch anchor across the debit. The transfer checker separately authenticates
the paid card against the ordered hand.

`Refund.accepted_return` derives the first transfer, consumption of the
recipient's credit, expiry of the private ballot and resumption of compulsory
discard for the original actor from an accepted same-round closing step.
`Refund.decline_free` proves that refusal advances past the window and keeps
the current round's credits unchanged, clearing them at rollover. The existing
weighted end-of-play measure covers the additional discard debt. These
results concern mandatory hand discards in the archived five-seat rules.

### Ordered status edits

`AtomicStatus.lean` relates checked requests to `Status.stepGranted` for a
fixed seat and scope. Each action requires its own evidence such as an
active card recognized by a receipt, a discarded card or sufficient shield.
Skill eligibility and the selected reply remain obligations of each replay.
The proof treats failed submissions as leaving the original state unchanged
and successful ones as appending the edit in order. The balance theorem
accounts for actual shield decrements including the zero boundary. Replay
refinement is for the recorded status projection. It assumes the caller
supplies a faithful window and does not certify arbitrary host state.
`node tools/verify-atomic-commands.mjs` exercises both the runtime and Lean
with valid, expired and altered traces.

### Checking a changed roster

`node tools/identity-intake/index.mjs --trial` regenerates `RosterData.lean`
and the referenced action, challenge and skill-kind books in a temporary
build. It imports these through `OpenSha` and regenerates the runtime export
before opening any games. Positive checks count complete traces and
submitted commands. For negative controls the full wire format must decode.
The normal identity validator must fail at the expected revision. The
runtime also checks the specific reason for each disallowed activation.
The roster proof and the replay checks do not justify accepting new natural
language or arbitrary caller-supplied programs. See
[trial admission](../docs/unified/heroes.md#trial-admission-from-reviewed-materials).

### Rule editions in identity games

A v1 evidence frame uses the archived rules and cannot carry an edition.
A v2 evidence frame requires the explicit edition 1 and a five-seat table.
These evidence versions are independent of the compact save format.
`ReplayWire.current` checks every versioned frame before the Lean decoder
runs. The unversioned decoder rejects an edition marker. `Frame.Safe`
includes the valid edition and layout. `Kernel.Transition` preserves the
edition, `Kernel.reject_changed_edition` rejects a changed edition and
`Kernel.proposals_preserve_edition` extends preservation to any sequence
of accepted or rejected proposals. The history theorem proves the same
property over successful replays.

`node tools/verify-rule-editions.mjs --proof` restores the original
combined-roster save and opens the same five versions in the current
factory. It verifies the two complete games, injects valid but incompatible
editions mid-game, and checks malformed frame headers separately. Save
restoration still checks the original scenario ID and pack. Historical
layouts keep the same rules when new commands are appended.

#### Passing one damage point

A v2 transcript has an explicit `pointOffer` field. Its value is empty
outside a per-point prompt and holds the program and remaining amount
inside the prompt. V1 transcripts omit it. A repeating block has a single
owner choice with an empty decline branch. A positive continuation
requires an owned entry from the generated table. When a decline leaves
another point, `RecordReplay.declined_point` preserves the actor, menu
size, people and piles, clears the step deltas and decreases the amount
by one. The proof assumes the initial prompt was recorded. It does not
derive every initial trigger from a damage event.

The same edition selects the legal targets of each recorded menu.
`RecordReplay.required_target` proves that a required selection never
offers the sentinel zero. The seed 21 replay checks this in a complete
game, declines the first of two points, restores the second prompt and
runs malformed successors through both validators.

An allocation with `freeOrder` exposes the entire reserved set to its
owner. During this subchoice, `pointOffer` appends the remaining physical
IDs in deck order. The independent validator enumerates the product of
those cards and eligible seats, checks the chosen move from processing
to the recipient's hand and requires the remaining queue.
`RecordReplay.option_membership` and `option_count` cover the menu, and
`given_once` proves a successful choice selects a reserved card and
removes exactly one occurrence. The implementation checks uniqueness.
Privacy is checked separately through the public view in seed 21.
## Discard-phase queries

`Frame.skip_authority` ties a request to an installed, currently visible
query. In the reviewed edition, `Kernel.accepted_skip` requires that exact
program after an accepted end-play command with no pending discard gift,
even when the hand fits its limit. `Closing.archived_route` and
`Kernel.archived_skip_debt` retain the original positive-overflow gate in
edition zero. This gate describes the old implementation.

A pending request carries the program ID and discard phase. Entering that
phase records whether the chosen effects actually skipped it.
`Closing.chosen_branch` checks that one-step receipt against the request,
responding seat and command. `Kernel.closing_decreases` counts the choice
even when neither branch owes any discards. `Kernel.slash_blocks_skip` and
`Kernel.reply_blocks_skip` cover played attacks and the reviewed owner's
attack replies during play. The latter guarantee depends on the seat and
effective face of that accepted reply.

`tools/verify-phase-skip.mjs` replays both editions with identical cards and
drafts. It checks card and seat ownership during a Duel, toggles each choice
and alters the receipt. Historical booleans are decoded only for a whole
matching wire layout, with a positive request rechecked against the compiled
query and outstanding debt. A historical transcript established the selected
command and resulting state but carried no separate branch receipt.
