# Unified ability scheduling model

Run `node tools/verify-unified-tla.mjs` from the repository root with Node 24+ and Java 11+.
The driver downloads the pinned TLA+ 1.8.0 release and checks its SHA-256, or uses
`TLA2TOOLS_JAR` when supplied. Missing tools, malformed specifications, incomplete
checking and unexpected negative-control outcomes fail the command.

## Effect edits and publication

[EffectStack](EffectStack.tla) models the six operations of the P1 stack.
Positions start at zero at the bottom. Each positive ticket labels an
occurrence with an authorized stable projection. Zero denotes an invalid
job in a mixed batch. The model consumes that decision as an input. The
authorization relation is in [EffectAuthority](../OpenSha/EffectAuthority.lean).

[EffectScheduler](EffectScheduler.tla) starts with two suspended parents.
Two reactions arrive before a pair of resumptions is inserted at the
original depth. The host may replace one of the six jobs, erase one, or
retain any of the 64 subsets. A separate top-first schedule updates by
ticket identity and checks every prefix. The host may execute any prefix
before committing or attempting to publish an invalid batch. Until commit the
saved stack and receipts must stay at the entrance snapshot. After commit,
continuations must drain in order.

One crash can occur before or after publication. A failed speculative
transaction starts again from the entrance snapshot. Published progress
survives recovery. The retry and recovery witnesses require at least one pop
before the crash. TLC visits 3,103 distinct states and checks termination,
recovery and delivery under weak fairness of progress. Six separate controls
drop batch admission, insertion depth, survivor order, removal after delivery,
rollback and recovery. Three more checks exhibit rejection after a pop,
retry after a speculative pop, and recovery with a replacement and some
durable work already consumed.

## Late card ownership

[EffectSettlement](EffectSettlement.tla) instantiates the direct physical
operations in the [P2 contract](../OpenSha/EffectSettlement.lean). The model
has two seats and two cards. The eight initial states vary the first card's
zone, the obligation to acquire it, and the order of the two parent jobs.
An interrupt can insert one of eight batches of up to two jobs. There is at
most one external change of life to dying or dead. Every pop consults live
ownership. A separate fold over receipts reconstructs the card locations and
checks that expiry, payment and delivery respected that history.

TLC visits 6,020 distinct states. Under weak fairness of popping or
publishing, every active child settles or the transaction aborts. The
controls independently disable source validation, debit ownership, life,
mandatory payment and exact rollback. Three witnesses exercise a dying
recipient winning a processing claim, two legitimate acquisitions from
discard, and rollback after three tentative successes and a change of life.
The finite ledger excludes new card issuance and damage propagation.

## Validation of counterexamples

The driver checks the exit class, exact property name, state counts and
traversal completion. A temporal counterexample also needs a stuttering or
looping behavior. Reachability tests negate just the requested witness.
Each configuration digest is recorded with its result. An unexpected
violation, parse error, incomplete traversal or timeout fails CI.

## Requests and replies

`UnifiedScheduler` models the control rules shared by `Ruleset.Cursor.move`, the
native trigger continuation stack, and the transactional `trySubmit` boundary:

| Model field/action | Runtime relationship |
| --- | --- |
| `revision`, `Reply`, `Reject` | Only the current owner and revision may answer; competing proposals retain their original revision. |
| `stack`, `Nest`, `Return` | The active child runs first; an active `(owner, rule)` key cannot reenter itself. |
| `payments`, `position` | A selected operation executes once and physical cards retain one location. |
| `durable`, `Crash`, `Recover` | Recovery returns to an atomically committed prefix, with the same continuation and consumed operations. |

The finite model has two keys, two seats, two clients, two physical cards, two
response windows per key and at most one crash. One client always supplies an
owner response. The other can send a wrong owner, an alternative answer or a
reply that becomes stale. Weak fairness of valid progress is assumed for the
`EventuallyFinished` property. A user who never responds is intentionally not a
termination guarantee. The game has a single authoritative reducer: this model
does not assume concurrent mutation of one JavaScript object is safe.

Safety checks cover ownership, current revision, replay prevention, active-key
exclusion, exact top continuation, one payment, stable card identities, and
recovery. In addition to reaching an empty stack, every request must
eventually be consumed or rejected. Disabling end-of-game cleanup leaves
a stale request in a terminal state and violates `EventuallyDrained`.
The runner also removes the serial check and the active-key check in
separate configurations. TLC must produce the specific `CurrentRevision` and
`NoReentry` counterexamples, respectively.

This abstraction assumes atomic persistence. It leaves disk failures, transport
and the effects of individual weapons or skills outside its scope.
`tools/verify-unified-dsl.mjs` also checks response rejection, rollback,
physical transfers and cold recovery against the host. The finite searches,
runtime observations and Lean theorems provide separate evidence.

## Running real rule bus labels through UnifiedScheduler

`tools/runtime-bus.mjs` compiles v2 programs and activates them in a five-seat
identity match. A rule asks twice. Its first yes commits a mark and one
draw. Between questions it emits a signal. The nested variant adds a child
listener on a different seat that asks twice and emits the same signal.
The active child cannot enter again. The capture runs all four binary
answer sequences without a child and all sixteen with a child.

`RuntimeBus.tla` extends `UnifiedScheduler` and executes its original
`Issue`, `Reply`, `Reject`, `Pay`, `Nest`, `NoChild`, `Return`, `Crash`
and `Recover` actions. It reads the issued commands and the reducer's
answer, execution, opening, entry and return labels. At decision boundaries
it compares the actual parked stack, top owner and ordered payment keys.
A queued alternative remains outside the save while the host reconstructs
the entire match from the committed prefix. The old command meets another
prompt with the same owner and menu, and the revision must invalidate it.

Host revisions count external actions. The abstract revision also advances
during automatic work. Each issue binds the recorded stamp, relative to the
root prompt, to the count of accepted model answers. The abstract request
retains the corresponding internal revision. The capture checks concrete draw
transfers and collapses a mark and its draw into one payment. The model's
two abstract card positions stay internal. The replay does not compare them
to the identity deck. Crash and recovery exercise a save round trip without
simulating a torn disk write.

The runner checks every label and rejects mutations to the observed stack,
payment, eligibility and replies. Removing the revision check must make the
real stale rejection impossible. Removing active-key exclusion must admit
the deliberately injected self-entry and violate the dedicated
`RejectActiveReentry` invariant. Client and seat domains and the Boolean
answer are checked even for externally supplied replay labels. The projected label stream is saved
to `.nsh/ci/reports/unified/tlc/runtime-bus.json`.

## Private material selection and interrupted payments

`ResourceWindows.tla` checks a two-card transaction over three distinct physical
IDs. The owner can cancel. A competing action may take one card between
selection and commitment. Payment revalidates the entire ordered selection,
publishes it and moves both cards to processing in one transition. Each item
must wait for a separate response before settling. A turn can end only when
all outstanding items have settled or the transaction was cancelled.

The model explores every ordered pair, all competing single-card debits and
no debit, and at most one crash and recovery. It checks exact occupancy by
set union and the sum of zone sizes. It separately checks disjoint debits,
order, privacy of the uncommitted choice, the nested response barrier, and
matching live and durable state. Under weak fairness of progress, every
pending window closes and the turn finishes. The finite search visits 389
distinct states.

`RecoverExact` compares the new live state and the new saved state with the
previous durable snapshot on every recovery. Resetting both copies to the
initial state would satisfy equality of the two copies but lose a paid
request. That mutation must violate this action property. Dropping weak
fairness separately supplies a stuttering counterexample to `Finished`.

The runner independently disables each of the availability, barrier, preview
visibility and atomic commit checks. It requires the respective
`ExclusiveDebit`, `NestedBarrier`, `PrivateChoice` and `SavedExactly`
counterexamples. Two reachability runs keep every guard enabled. They must
reach a conflicting selection and a completed two-card settlement following
recovery with a pending response. This model abstracts interleaving of
resource effects inside a serial reducer. It assumes atomic persistence at a
decision boundary and does not model a disk or network protocol.

## Interruptions, turn boundaries and expiry

`DecisionWindows.tla` defines a relation from a current decision and command
to a set of allowed next decisions. It contains no seed or recorded trace.
`TurnWindows.tla` explores it independently and `RuntimeWindows.tla` checks
observed `trySubmit` attempts against the same relation with all guards on.

The search covers five seats, one competing packet, one turn transition,
one optional debit at judgement, two outstanding offer serials and up to two market recipients.
It begins at an optional debit, a restricted play phase, or a pending offer
interrupted by a counter or rescue. A miss can settle immediately. Damage
can suspend the parent across a new trigger, a replacement judgement and a
payment, or across a rescue. The parent remains present exactly once until
settlement or expiry. A lethal interruption ends the game and drops the
continuation without paying a reward. End-phase decisions retain the current
turn restriction until the turn advances.

TLC checks the responding seat, single debit, exact nested return order,
turn restriction, terminal expiry and correspondence of pending and parked
continuations. It checks that every scope finishes, every waiting parent
settles or expires, and every nested offer returns under weak fairness of
valid progress. A second client may queue an alternative response at any
decision. It may win, arrive during an interruption or compete with a
resumed offer. Every packet must be delivered. Finishing a scope can
transfer control back to play or ordinary judgement. It need not terminate
the match. Separate runs disable
the seat, revision, quota, stack-top, restriction and expiry guards in turn.
Each must violate its specified invariant. Two more runs with all guards
enabled require a late response after terminal expiry and a stale proposal
with the same actor and command shape as the new prompt.

## Comparing real game runs

`tools/runtime-windows.mjs` plays six full matches. For every accepted action,
TLC checks the sole seat with available actions, the actor and revision,
ordered phase and turn events, restriction lifetime and terminal closure.
The event sequence can cross multiple turns in one command. Focused checks
also examine the following contiguous revision ranges. Both endpoints
are included.

| Seed | Revisions | Additional obligations |
| --- | --- | --- |
| 324 | 79–83 | End phase, return, immediate use and reveal keep the restriction until the next turn. |
| 0, accept | 70–71 | Debit a delayed card and draw one after a miss. |
| 0, accept | 114–118 | Retain the parent through three responses and release once without a reward. |
| 0, decline | 70–71 | Decline the debit and hand control to the ordinary counter window. |
| 10283 | 165–167 | A fatal rescue pass expires the suspended debit. |
| 10025 | 71–76 | Finish the inner counter offer before resuming the market and original offer. |
| 10183 | 58–61 | The rescue offer resolves before its parent. |

The capture fixes a seat permutation per scope and uses relative revisions
and turns. It checks physical card, target, transfer, damage, event and
return-frame identity before erasing those details. It reads prompts,
stack frames, marks, events and transfers directly from the reducer.
Each focused decision is restored from its encoded command prefix before
testing foreign seats, future revisions, out-of-range menu indices and
competing proposals. The latter retain the revision of the original menu.
Rejections must retain the entire state, match identity and save bytes.
Two collisions at the closing and rescue windows preserve the actor and
every choice field. Submitting the old command fails. Changing only its
revision on a separate branch succeeds. TLC checks both branches, the
projected no-op, accepted successor and link to the full match. Deliberately
corrupted observations must fail the same relation. The replay cursor never
uses acceptance as a guard, and the runner checks that TLC visited every
recorded index.

The driver writes the projection to
`.nsh/ci/reports/unified/tlc/runtime-windows.json`. The adjacent
`summary.json` includes input hashes, model bounds, case results, coverage
and the names of mutated observations. Run the driver before invoking TLC on
`RuntimeWindows.cfg` from this directory. The replay state count measures
visited trace positions. The exhaustive state counts apply to the bounded
models alone. Other seeds, arbitrary effect stacks, all legal card choices
and all possible interleavings of hero programs remain outside this check.

## Replaying real stack edits

[RuntimeEffects](RuntimeEffects.tla) reuses the admission and edit relation
from [EffectStack](EffectStack.tla). Its input is a selection of production
stack segments from 21 identity games covering all 79 versions, eleven
laboratory games and five contest games. The sample records the game index,
scenario and seed, plus the seat order and captain for each laboratory game. The
[recorder](../../tools/effect-runtime/record.mjs) observes the inputs and
the actual stack after each operation. Lean checks all segments with stable
authorization data. TLC checks at least one segment from every game, every
observed edit and kind combination, batched pushes, in-place interruption
and ordered filtering. Occurrence IDs distinguish equal payloads.

There are 178 segments with 3,513 steps, hence 3,691 distinct replay positions
including the initial checkpoints. Progress does not depend on matching an
observation. At every step TLC checks the exact pending stack and delivery,
rejects a malformed edit of the same kind and rejects a mutated output.
The common record encoding must leave unused arguments at their defaults.
TLC also tries each unused argument separately, including a positive job
ticket on a pop and a nonzero offset on a push. Removing admission,
insertion depth, survivor order or removal after a pop must yield the
designated counterexample. CI checks the SHA-256 of the same
`.nsh/ci/reports/unified/tlc/runtime-effects.json` that the Lean differential
exported. The sampler distinguishes terminal cleanup from live pops and
requires a live pop for each of the 149 kinds. The full runtime comparison
also requires a live pop for each of the 312 payload shapes before sampling.
The independent bounded searches above provide separate scheduling coverage.
