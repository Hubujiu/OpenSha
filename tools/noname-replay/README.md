# Noname source-function replay boundary

GPL-3.0-only tooling, sourced from the official GPL-3.0 Noname repository at commit `8bacf20aa4be118c50b573678a53b12bf7e34280`, tree `295b698d6407be077fbb1d3b25c6d5237e4f1490`. Upstream authors/notice and [license](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/LICENSE) are retained. No upstream source or media is bundled. The eight source paths, Git blob IDs, SHA-256 and exact fragment line ranges/hashes are checked into the source lock; hydration verifies only the eight blobs exist in the partial Git store, no checkout or media.

```sh
node tools/noname-replay/prepare.mjs /tmp/noname-replay-git
NONAME_REPLAY_REPO=/tmp/noname-replay-git node --experimental-vm-modules --test tools/noname-replay/replay.test.mjs
# After producing a strict fixture-match JSON:
node --experimental-vm-modules tools/noname-replay/cli.mjs record /tmp/noname-replay-git match.json receipt.json
node --experimental-vm-modules tools/noname-replay/cli.mjs replay /tmp/noname-replay-git match.json receipt.json replay.json
```

Example bounded input (not an identity match):
```json
{"matchId":"fixture-1","initial":{"globalId":0,"startTime":1000,"delayed":0},"inputs":[{"seq":0,"actor":"p1","op":"deck","cards":["c1","c2","c3"]},{"seq":1,"actor":"p1","op":"shuffle"},{"seq":2,"actor":"p1","op":"draw","count":1},{"seq":3,"actor":"p1","op":"id"},{"seq":4,"actor":"p1","op":"utc"}]}
```

## Actual source boundaries

- `get/index.js`: `rand` lines1463–1469, `id`2076–2078 (random component **and** incrementing `lib.status.globalId`), `time`3146–3152 (start, delayed and paused date), `utc`3153–3155.
- `init/polyfill.ts`: remove helpers465–506, randomGet/randomGets/randomRemove/randomSort528–599; original source implementations execute in a separate realm, TypeScript types erased.
- `library/index.js`: original `getUTC`8988–8990; `status.globalId` initialization evidenced at8678, actual app bootstrap does not run here.
- `game/index.js`: `createEvent`6011–6020 uses explicit parent or started event, adds to native parent `next`, or sets status event. `status/index.js`12–18 actual getter/setter; entire original `library/element/gameEvent.ts` and `GameEvent/GameEventManager.ts` module code executes after TypeScript type erasure, with original native parent/next proxy and event-stack operations, not an imitation manager.
- `mode/identity.js` is verified/read for context only (e.g. beginner at301, chooseCharacter1675 and random selection1687+); does not execute. Online/networked input, actual UI choice timing, scheduler, triggers and AI decisions remain outside this boundary.

The realm provides controlled Math.random and Date reads only for these actual code paths, clock/ID initial state, explicit fixture input (actors are labels, not authentication), and an observation-only `globalEventHandlers.addHandlerToEvent`/announce sink. The source Event/Manager methods run, but absent imports (Player, compiler, UI dependencies) intentionally do not provide those functions. The recorder does **not** simulate native handler dispatch. It rejects invalid inputs, nonfinite/sparse/unsupported values, disallows unknown operations. Timer, network, browser storage, crypto, performance and DOM access fail explicitly if reached; asynchronous scheduling, microtasks, platform callbacks and unknown imports/side effects elsewhere in the actual app are unproven. The Node VM is an execution boundary for trusted, fixed source, **not** a sandbox for untrusted JS.

The receipt binds fixed source lock and runtime (Node and V8), exact match inputs and initial state; each entry has ordinal, input step, kind and exact strict JSON value. It records every observed RNG/clock read, event creation/publication order, result and bounded state checkpoint after each input. Replay consumes the recorded random/clock values without calling live providers; all entries—including array order, ID counter, deck/hand, native event root/stack/parent/next links and event-set receipt—must match, with neither extra nor missing entries. The digest detects accidental receipt alteration; a digest alone is not origin authentication. The tape and checkpoint are internal private evidence, not a multiplayer viewer or access-controlled log.

A full app acceptance must independently capture actual actor choices, branch-specific random draws and time reads, scheduler ordering, hidden state, persistence/config/pack setup and all other external decisions, then run an actual legal match and compare its appropriately scoped native state. Different outcomes cannot pass by sorting away event order or suppressing unobserved fields. This tooling deliberately does not claim full-state comparison, full match replay, complete game isolation, server authorization, ranked fairness, or any hero playability. Every receipt has `fullMatchAccepted:false`.

## Acceptance

Actual pinned source fixture: 23 actions, 94 ordered entries, 14 RNG reads, 3 clock reads, 5 native event-publish notices, exact re-execution. Includes real deck shuffle/remove/sample/excluded choice, ID counter increment, paused time, native parent+child insertion and pop ordering; native host random/clock capture also replays exactly. Negative controls: altered RNG/clock, initial/input identity, checkpoint, publication, reordered tape, missing/extra entry, stale receipt digest and unsupported input. Changes recompute the digest in several negatives to test actual execution divergence, not only seal verification. Source-only qualification; no full game acceptance.
