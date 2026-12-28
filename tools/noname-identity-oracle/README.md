# Noname identity source-only feasibility test

This is an isolated upstream source execution experiment, not a game
feature or formal equivalence claim. No source game code is changed.
The upstream GPL-3.0-only project is libnoname/noname, exact commit
8bacf20aa4be118c50b573678a53b12bf7e34280 and tree
295b698d6407be077fbb1d3b25c6d5237e4f1490; original authors and license
are preserved. OpenSha GPL ffd950b remains unchanged.

The scoped push workflow derives an explicit source/style-only lock
from the pinned Git tree, verifies each materialized blob, excludes
media, installs pinned upstream dependencies without scripts, and
launches actual upstream Vite/Chrome app bootstrap. Browser network
routes deny all external requests, actual audio/media and fonts; simple
original inline SVG placeholder substitutes only for image requests.
The local file-system proxy fixture is read-only and only serves
code-lock paths, with all file writes denied. New browser context and
synthetic IndexedDB configuration use actual identity mode and the
original UI/AI; a seeded Math.random controls one known input source.
No actual user data, account, protected imagery, music or voice is used.

The test only reports actual visible/engine-observed progress. It must
observe two actual initialized seats, native UI action, actual useCard
history and terminal before claiming a completed game. It runs the same
seed again only after a complete first match and compares canonical
observed state/history/inputs; unequal replay exits non-zero. Other
randomness/time/state dependencies are not silently normalized into
a proof. If boot or legal action stalls, the workflow fails with its
actual bounded diagnostic. No media/screenshot artifacts are uploaded.

## Recorded first experiment and follow-up

The first scoped run 52209231752 (3f46180c, job 161448929775) reached
native terminal state twice, but the seeded replay gate failed: the
last history segments had 63 versus 40 events and 1890 versus 779 RNG
calls. This is a genuine hold, not a deterministic replay proof.
The follow-up captures full getAllGlobalHistory, the native onover
boolean, strict same character and auto prompt windows, observed deal,
zone state, event switches and random draw ordinals. It compares these
observations strictly; unknown event fields/ancestry and the separation
of wall-clock observations are explicit limitations, not evidence of
complete replay or security. The first divergence is reported without
publishing raw hidden card states. Five seats are not admitted until
the two-seat replay is explained and independently validated.

The second scoped run 52210255426 (6856fa2, job 161452261821)
held during the actual pre-round gameDraw hand replacement prompt:
6 all-history events; 4+4 cards and 153 deck; no page error or
external/media request. It was not a terminal match. Native content.ts
blob b8bbd780a0085f8d6a9ae54787bf9583e8633bc0 calls create.confirm('oc')
and awaits the original human confirmation while the event actor can
be the lord, not the local human. This follow-up declines only that
exact legitimate visible native prompt, records its initial physical
zone observation, and proceeds to the separately bounded first owned
turn input. No source rule or decision semantics are changed.

## Fourth experiment: source/timer provenance and strict input replay

The third original-app run 52210827814, exact 6903350, completed two
native two-seat games with the same complete observed 341-event history
and result. Its strict trace still failed: draw 680 produced the same
value with different ambient event (phase versus gain). Four checkpoints
and all event summaries are identical; 14 result-key families and two
unmapped event switches remain unresolved. Recorded aggregate evidence
is frozen at 4a36656f (Native-Identity-Two-Seat-Actual-Observation.json).

The fourth test extends the independent GPL browser replay adapter
from OpenSha 02b2ef46, tools/noname-browser-replay/browser-replay-adapter.mjs
(blob 3a48f06e72b64accc135df02d322a1036d6ced8d), using exact source frames,
native EventManager object refs, clock/timer schedule/fire/cancel values,
logical native input/checkpoint records and bounded full ordered tape.
The fixed-seed provider advances as a replay shadow check; actual source
values come from recorded tape. Recording/replay is installed before
original App imports in the same realm; external observation reads its
own saved native clock, not the game's tape. Unknown entropy, unknown
source, mismatched order/context, unresolved data or tape truncation
remain HOLD. No timer scheduling or game rules are rewritten. The single
scoped job first runs an independent small contract, then one full native
capture, one strict replay attempt and finally a bounded second seeded
observation if the first terminal capture was valid. A failure is never
overwritten by a later successful/partial observation.

A private in-process physical checker (exact source blob
edf016e48427534d7d5c753da435e3ef442abd38, from 7f8838d0) receives the
actual private enumerated zones at native checkpoints. Only its aggregate
report is emitted. No complete physical universe/creation/movement
ledger is assumed, so global conservation and production remain HOLD.
The borrowed tool is GPL; repository license and authorship retained.

## Production-runtime packaging follow-up

Fourth run 52212542295, exact 44e40a1, job 161459565379: the five
small tape checks passed. Actual App bootstrap stopped before play
at four tape entries/3727 bytes due to unsupported entropy from Vite's
injected development client (`/@vite/client:745:27`, crypto.getRandomValues).
That is a genuine infrastructure HOLD, not an engine discrepancy.
This follow-up attempts the original pinned package build (JIT and core)
with code/style/typing/build dependencies only; dependency lock and
source blobs are checked. An original text fixture substitutes the
missing font-directory copy target, not a font. The actual build is
served by production Vite preview, and the HTML and browser route
explicitly reject a dev client. The strict crypto guard, source timer
tape, native event and physical HOLD are unchanged. Production JIT or
other build behavior can still legitimately fail this isolated harness.
No service-worker network operation, media access, or compatibility
claim is authorized simply because a package builds.

Fifth run 52213084924 (15843dc, job 161461288347) proved the pinned
original production build succeeds: 665 code/style/build inputs and
980 generated files, about 46.6 seconds in the build step. Five tape
contracts passed and the production page made no dev-client request.
Boot advanced into identity mode but held on the tape's overly narrow
non-finite timer-delay rule at generated Create.arena line 2078 (77
entries, 75 random calls); original browser source also reported TS
module MIME/404 failures. This follow-up preserves valid primitive
WebIDL timer delay argument types, including explicit tagged NaN,
positive/negative infinity, negative zero and missing/undefined, and
passes the original arguments to the native scheduler. Replay still
matches the whole tagged request/timing sequence. Object/function or
unknown timer inputs are not coerced twice or silently accepted. Added
small timer argument and rejection checks, exact generated caller
source and bounded failed-resource path/MIME reporting; production TS
transport errors are not ignored or patched into success.

## Unexecuted controlled-replay integration draft

This separate task draft does not run full App CI and is not an accepted
controlled scheduler. It preserves the sixth true production record
(b52dea3 receipt) and exact failure. Prepared collection changes bind
the tape identity to source-tree/lock/config/candidate/browser/timezone,
freeze the first replay fault ordinal and token, preserve raw wrapper
stacks separately from exact source/native/unknown frame sequences,
record actual `onover` local perspective and same-callback terminal state,
and classify the original initial root sentinel only if exact native
source object identity, manager, finished/unstaged state and actual
first root transition are observed. The original `initialGameEvent()`
anchor is init/index.ts blob 60c482a4c2307dddf9243f9de8d18424d2b16517
line 37, GameEvent.ts blob c5282df24855b47bd60eaf3774230a2ffbabc640,
and GameEventManager.ts blob e4794554f55676e28ba401bdac876f5f6b1d08dc.

The remaining controlled timeout helper is being independently validated
against real Chrome using actual source `onfree` callbacks; it is not
implemented by changing gameplay or making synthetic source events.
Do not use this draft as strict-replay evidence. No new full App has run;
the current independent candidate continues to be 3893ac2 with full
record and failed replay.

## Seventh candidate: real validated pending-timeout helper

The prior draft is now connected to the original independently tested
controlled timeout helper, exact OpenSha commit
35673ae24c383da6c7db23e9301bb9f6159e76c4, blob
ff279a788d67a762b87586d5f24eda0e47f23e13. Its actual #193 Chrome run
52215863560/job161470191469 recorded original `lib.init.onfree` 500/100/100
ms callbacks and native DOM Button ID/shared RNG behavior; 208 tape
entries and six real recorded/replayed callbacks, with 14 actual
negative cases. This candidate imports that helper unchanged. During
recording original source timeout callbacks use native scheduling;
strict replay delivers only a matching real pending callback in its
recorded order via a separate browser host task. Schedule/cancel,
primitive actual delay/args, original callback source, actual source
stack and native event context remain strict; no game events or results
are fabricated. A mismatch freezes its first ordinal. Unknown native
callbacks/intervals/RAF/queueMicrotask remain HOLD; Promise internals
and unfinished terminal cleanup are not asserted equivalent.

The single scoped CI first syntax-checks both adapters, runs the earlier
Node tape contract and a small real Chrome glue fixture (native record,
controlled replay, altered input rejection), then builds original
production source and attempts one complete record plus one strict
replay, with another bounded seeded observation only if the complete
recorded tape is available. Actual same-host physical checker remains
unmodified and reports observed IDs/sets separately from global proof.
No result, proper full App replay, five-seat game, or production
admission is claimed before this actual run.

Seventh run 52216560114 (ca1e6023, job 161472420261) passed the seven
Node tape checks including first-fault freeze, but the new Chrome glue
fixture failed before its assertions: `installReplay is not defined`
when accessing a separate evaluation realm. Original production build
and App execution were skipped. Follow-up only exposes the fixture's
own installed function explicitly to its subsequent `page.evaluate`
call and checks the injection before proceeding. The App runner and
validated helper are unchanged; the failure is not reclassified.

## Unexecuted combined scheduler draft after eighth run

The eighth actual run 52216837863 (de796262, job 161473307626) passed
seven Node checks, three real Chrome glue checks, and original source
production build (980 files). Original App boot reached the identity
arena, 75 RNG calls and 79 tape entries, then deliberately held on the
first unsupported `setInterval` at compiled Create.arena 2543:28.
No additional game/replay passed. The source-only inventory is separately
fixed at 92e6402 with actual 8-assertion scoped CI and 665 exact inputs.

This non-running draft prepares the independently real-tested interval
helper #195 exact5e57fa4d/blobc44d97024acb5ad3e9b4c8a124092b5a2ea43342
and source-site-gated microtask helper #194-context exact dd584d47/blob
648d369dd70f9a0ec4a36e658c8a8030c6695cf0. The generated cache microtask
callsite is explicitly bound to the pinned original source and actual
generated JS hash; no other microtask site is admitted. Controlled timer
source callback, primitive arguments, source site, handle and repeated
occurrence remain exact. Unknown RAF/native resolver and other scheduler
APIs are still held until independent original-source evidence.

A bounded native result receipt captures actual onover local perspective,
source history and private state in the same native callback; the pending
actual timer/microtask descriptors are joined to their exact original
schedule records and checked occurrence-by-occurrence before sealing. No
source clear is fabricated; application cleanup and full runtime remain
HOLD. The empty-pending strict finish is unchanged for standalone tests.
This draft adds combined real-Chrome glue/cancellation/microtask and
bounded-pending tamper tests, but those changes have not yet been run.
Await the other validated scheduler modules and one final scoped test.

## Combined independent validated helper glue

Actual narrow original-source evidence: DB #196 62e1bcfe3c002dcfc010b67c4286840618e51e76, blob1b0e3791328c2f7eb49f75fe9b9ba2ceaa3d8b61, run52219398985/job161481497659 (bounded exact native timer identity); voice dd584d471068b4c2845b452e946bbacbcd6b6c08 blob648d369dd70f9a0ec4a36e658c8a8030c6695cf0 (real original cache microtask); engine 232481fdfb43622a219ec4b3bede5020dfcb46a0 blob98331fd66b07f863638e71ddfedc0c9c68cd1ed0, run52219449345/job161481663447 (real actual original RAF `$elementGoto` and declared helper boundaries). All three helper files are copied byte-for-byte. The timer helper's independently tested `captureBoundary` seals the same native callback with actual source history/state and actual pending microtask/RAF registration descriptors; schedule/occurrence and callback identity are independently cross-checked. Original source-generated RAF sites are allowed only at exact independently inspected expressions, tied to the generated file hashes and original source blobs; unknown schedules and cancellations remain HOLD. Direct native Promise resolver callbacks remain unsupported in this production candidate; #194 proved only a tightly scoped wrapper, not an actual production invocation.

A separate glue-only scoped workflow first validates the combined Node and
real Chromium fixtures, including actual timeout, interval, native microtask,
RAF/cancel, exact bounded pending snapshot and altered input/occurrence
rejection. It fetches no upstream game assets, builds no original App and
does not run an identity match. Only after this exact glue gate is green
may the original App scope run once. No gameplay or main branch is changed.

Combined narrow glue actually passed at e9cff5b (run52220257190/job161484266094): seven Node checks and six actual Chrome checks. Ninth App workflow run52220421765/job161484783494 again passed the same glue and generated 980 production files, and verified the generated native cache microtask site `/noname/ui/create/index.js:1483:7` with SHA256 `8586dafb50fc50a59ba6e09da36f23b9efb20b157971290c966a88fe3abefe2c`. The actual App step then stopped before boot with `NONAME_RAF_SITES: unbound variable`: the build workflow failed to emit its already-required RAF pin environment variables. This is an infrastructure fixture defect, not evidence of any original source replay. The follow-up only inserts the explicit generated RAF source mapping and asserts the variables before consumption; the previously real-green adapter and helper bytes are unchanged.
