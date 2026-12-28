# Host-private physical identity / conservation checker

Original Noname source pinned at 8bacf20aa4be118c50b573678a53b12bf7e34280. Independent read-only tool. It does not execute game code, write a native Game, obtain hidden cards through UI, or authorize payments.

Call the pure module in the trusted full-App test host, using actual raw source snapshots retained in memory only. No private card data, opaque UI tokens, or original hidden source logs are returned or written by the checker:

    import { checkOraclePhysicalRun, PHYSICAL_SOURCE } from './tools/noname-source-gate/physical-checker.mjs';
    const report = checkOraclePhysicalRun({
      source: PHYSICAL_SOURCE,
      match: hostMatchIdentity,
      expectedSeats: ['0', '1'], // Actual initial seat setup, not inferred from survivors.
      checkpoints: [
        { ordinal: 0, point: 'initial', state: actualOracleState,
          universe: null, unknown: ['not-yet-audited-source-zones'] }
      ],
      intervals: []
    });

The actual oracleState collector currently gives players with seat and zones h/s/e/j/x and the global zones cardPile/discardPile/ordering/special containing objects with id. The checker uses only physical ids, not card faces. A seat/zone key is seat/0/h, global/cardPile, etc. Unknown or omitted seats/zones matter; the known list is **not** a declaration that no other source physical zone exists. Ordinal is observation ordering, not an authenticated legal native command revision.

An optional universe is {basis:'native-creation-ledger'|'native-dom-scan'|'observed-zone-union',ids:[stable physical identities]}. DOM/observed union are not independent; do not label them creation ledger. Source creation ledger must be independently observed from initial native physical object creation through actual creation and retirement, not reconstructed from the same zone snapshot. Missing/unobserved zones, virtual wrappers, dynamically located or removed cards belong in unknown coverage. Do not silently deduplicate aliases; audit their actual source semantics. IDs must be stable within one match, with uniform primitive type. Equal faces are separate physical identities; virtual cards or a reused id without a new identity epoch are unsupported.

An optional adjacent-checkpoint interval is {fromOrdinal, toOrdinal, coverage:'partial'|'complete-declared-observation', receipts:[{ordinal,event,op:'move'|'create'|'retire',id,from,to}]}. Receipt ordinals are 1-based per interval, event is an actual observed native event reference, from/to are actual zone keys (create from null, retire to null). A card moved to an unobserved/removed zone is not proven retired. Only actual independently captured physical construction/destruction should use create/retire; do not infer those operations from sampled set differences. Under a declared complete interval, the checker replays exact ownership location, rejects wrong custody/duplicate creation/reused retired id, and compares final locations. Partial or unavailable receipts do not prove a full replay and stay HOLD.

No source capture profile is approved as globally complete yet. Even when an independently declared registry equals all enumerated zones and a declared full interval mathematically replays, the result is only conditional-pass for that declared evidence. All six global claims remain HOLD until source coverage, command authority, and semantic proof are independently established. No input complete flag can grant acceptance. A rejected observation does not by itself prove a source game bug; capture errors must be distinguished.

The known two actual source terminal matches are summarized in 4a36656f2c8e20ab8089c3745cfadfed07cbe925, blob 11df20e8091cea1746565d57e75b998a451c31b7. Their raw ID arrays were not retained. The pinned summary counts 161 and zero reported missing ids at all eight sampled checkpoints; the checker explicitly returns HOLD for physical identity/conservation, and rejects a forged claim that counts prove conservation. This is a real count-only evidence classification, not a new native run.

The separate synthetic controls exercise actual checker logic, including observed duplicates, missing coverage, equal count/different ID, invalid ids, wrong custody, duplicate/retired creation, bad receipts, conditional replay and raw-ID non-disclosure. Synthetic tests are not source gameplay evidence. A future actual full-app run can import this exact module and return only its aggregate report alongside the capture completeness receipt. Do not publish or persist raw hidden physical identity arrays.
