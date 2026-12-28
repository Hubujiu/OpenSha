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
