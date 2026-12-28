# Unified ability scheduling model

Run `node tools/verify-unified-tla.mjs` from the repository root. Java 11 or newer is required.
The driver downloads the pinned TLA+ 1.8.0 release and checks its SHA-256, or uses
`TLA2TOOLS_JAR` when supplied. Missing tools, malformed specifications, incomplete
checking and unexpected negative-control outcomes fail the command.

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
recovery. The runner also removes the serial check and the active-key check in
separate configurations. TLC must produce the specific `CurrentRevision` and
`NoReentry` counterexamples, respectively.

This is an abstraction. It does not prove disk writes are atomic, implement a
network protocol, model every weapon or skill, or establish a refinement map
from every native `Effect` to TLA+. The actual runtime is tested independently
by `tools/verify-unified-dsl.mjs`, including native response rejection, rollback,
physical transfers and cold recovery. Test observations and a finite TLC search
are recorded separately from Lean theorems.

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

The runner independently disables each of the availability, barrier, preview
visibility and atomic commit checks. It requires the respective
`ExclusiveDebit`, `NestedBarrier`, `PrivateChoice` and `SavedExactly`
counterexamples. Two reachability runs keep every guard enabled. They must
reach a conflicting selection and a completed two-card settlement following
recovery with a pending response. This model abstracts interleaving of
resource effects inside a serial reducer. It assumes atomic persistence at a
decision boundary and does not model a disk or network protocol.
