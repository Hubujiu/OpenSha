# Noname choice journal compatibility boundary (independent trial)

Source: [libnoname/noname@8bacf20aa4be118c50b573678a53b12bf7e34280](https://github.com/libnoname/noname/tree/8bacf20aa4be118c50b573678a53b12bf7e34280). This is original GPL-3.0-only OpenSha code. It does not vendor Noname, copy media, implement a card/skill, or claim runtime equivalence.

## What the fixed source establishes

The source inspection and pinned blob/line audit are **not** a live upstream execution.

| Source | Actual relevant behavior |
| --- | --- |
| [GameEvent](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/noname/library/element/gameEvent.ts#L113-L218) | An event is an asynchronous object; awaiting it can wait for its parent queue. `forResult` returns the event's result after awaiting. The queue links actual event-object parents; a name is not a unique event identity. |
| [GameEvent execution](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/noname/library/element/gameEvent.ts#L248-L355) | Actual start/next promises, child events, pause waits and after events; not a serializable JS continuation. |
| [GameEventManager](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/noname/library/element/GameEvent/GameEventManager.ts#L10-L52) | Active event and explicit stack membership are based on object identity. |
| [Player.chooseCard](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/noname/library/element/player.js#L6579-L6653) | Creates a distinct event and assigns its actual player; configures candidate selection/filter. |
| [chooseCard content](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/noname/library/element/content.ts#L7804-L7924) | Native results can contain physical card objects; direct/auto/UI/online/AI paths differ. A selection result alone is **not** a transfer, use or damage. |
| [Card initialization](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/noname/library/element/card.js#L313-L329) | Card IDs are produced in native context. No guarantee they are stable across independently reconstructed games or equivalent to face/suit. |

## Contract

The host supplies an authenticated match identifier, seat binding and per-match key (random 256-bit key by default). Identity is allocated in deterministic event journal order using a keyed opaque ID. Identical authorized private journal and key replay to identical event identities and revision stamps. Neither global event ordinal nor private global revision is disclosed to clients. The offered opaque stamp is bound to match, exact revision, current event and owner.

Only the trusted adapter can open events, publish a finite ordered menu, confirm a result, explicitly reveal selected physical card IDs, and close. A remote player can submit only `{match,event,stamp,option}` with its actor determined by the authenticated transport rather than by request data. Views are detached, audience-specific: the owner sees only its current menu, then its submitted token, then its confirmed result; other viewers see only positively disclosed public facts. Public facts are generic selected-card disclosures, never inferred card use, payment, skill, damage or transfer. They do not expose private event IDs, event names, private option counts, or raw journal state.

The finite menu stores physical IDs separately from target/control tokens. This trial accepts only cards demonstrably attributed to the chooser in hand/equipment/storage by the trusted adapter. Repeated appearances of a physical card must agree on owner/zone. It does not decide legal cards, filters, selectable sets, or effects. Dynamic filters, foreign/hidden-player card selections, auto/AI decisions without a separately captured menu, concurrent choices and unsupported result shapes must be held rather than guessed. A declaration of choice owner and separate parent owner does not imply that the parent has legitimately used the card. The historical OpenSha delegated-payment 52-match receipt `dd6efdffc168623c6e2824da29724bee36902073` is a compatibility reference for this separation, not an upstream Noname test.

The trusted adapter must maintain the map from actual event objects to bridge IDs, and actual physical card objects to durable within-match IDs. A fresh card with the same printed face is never sufficient. For an async choice, capture the actual native event/player, bind its ordered legal menu to the offered event, accept only the matching stamp, and then confirm the actual native result from that event. For native control choices, a returned index may be translated only using that same captured menu. Native callbacks such as `forResult` must be mapped by source observation, not invented on the client. Unexpected result, stale callback, wrong actor, wrong physical ID, missing custody, or unmatched order must stop the bridge operation without advancing its revision. The bridge does not undo external native side effects; production integration must coordinate engine commit/reject separately.

`trustedSnapshot()` contains hidden state, match secret and complete accepted journal. Only trusted server storage may retain/read it. `restore` replays every entry with the same transition checker and checks its hash-chain digest. This detects accidental inconsistency, not a malicious trusted store rewriting both data and digest; it is not an authenticated external save format. Restoring the bridge is **not restoring the live native engine, executing pending JS promises, or rolling back physical cards**. A real engine checkpoint plus reattachment to actual event/card identities is required before resuming native play. Until then the restored bridge is only an evidence/replay boundary. The prototype is Node-only; it is not yet an NSH runtime integration or a networking endpoint.

## Separate trigger order gap

The source [GameEvent trigger scheduling](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/noname/library/element/gameEvent.ts#L519-L665) anchors ordinary seats to current phase before event source and player, sorts ordinary candidates by per-seat priority, and places first/last groups around ordinary seats. [arrangeTrigger](https://github.com/libnoname/noname/blob/8bacf20aa4be118c50b573678a53b12bf7e34280/apps/core/noname/library/element/content.ts#L4043-L4103) rechecks eligibility on each loop and uses a real asynchronous same-priority choice; a cancelled indexed skill removes its remaining candidates. This is not a global-priority sort.

Future actual upstream runtime fixture: three seats A/B/C, phase C and event source A; firstDo/lastDo boundaries, two equal-priority ordinary C candidates and a larger-priority ordinary A candidate. Script the actual C choice, mutate remaining eligibility or cancel an indexed candidate, capture real event/owner/order and outcome against the fixed revision. Static anchors are already checked; execution of this fixture is **not yet performed**. Do not infer a real result from an invented schedule. Phase-draw event progression, fixed quantities, native physical payment/transfer legality, and IR lowering belong to their separate adapters.

## Verification

```sh
node --test tools/noname-bridge/journal.test.mjs
node tools/noname-bridge/verify-upstream.mjs /path/to/pinned-noname-checkout
```

The first is original compatibility-contract behavior (including recovery, rejects and projection); the second checks exact upstream git blobs and line anchors only. The latter is deliberately labelled `runtimeExecuted:false`. Neither asserts complete Noname runtime equivalence, 700 hero support, or production acceptance.
