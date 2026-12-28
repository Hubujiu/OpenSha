# Source-runtime admission supplemental scopes

Independent append-only follow-up to the exact already reviewed #186 scopes and SHA256 `5bd3b95611b6d800e8377f778060e58e0cf7362ddeb0fb65b965524c024dd779`. The previous failing run is not erased or reclassified. This tool consumes two externally reviewed manifest digests and independently checks the original actual aggregate receipt bytes by SHA256 AND Git blob. The raw aggregate is not copied into this branch.

The new evidence is:
- [Second actual App attempt](https://github.com/Hubujiu/OpenSha/actions/runs/52210255426/job/161452261821) exited 2: booted, native gameDraw human mulligan not handled, six all-history entries, zero terminal or observed legal useCard. A real pre-game blocker, not a completed match.
- [Third actual App attempt](https://github.com/Hubujiu/OpenSha/actions/runs/52210827814/job/161454090738) exited 3: two 2-seat over/onover observations (the local boolean false twice), three observed native UI input kinds, 341 observed all-history entries and identical history/switch digests, four identical *declared business-field* projections independently rederived from actual aggregate. The four raw checkpoint hashes and clocks differ. Strict replay hashes differ. The RNG counts and final states are equal, first differing context ordinal 680 has same generated value but phase vs gain. The complete value tape is not present in the raw aggregate so equality of all RNG values is not independently verified. Unknown result shape types 14 and unmapped switches 2 remain; terminal local onover is not a global winner protocol, no physical conservation or complete history semantics established. This is not a second separate seed or a new 5-seat mode. The four terminal flag observations across first and third attempts are repeated 2-seat trials using the same seed, not four coverage scenarios.
- [Bounded Chrome replay](https://github.com/Hubujiu/OpenSha/actions/runs/52210539232/job/161453177432) success: 3 old scheduler fixture scenarios plus 1 dynamic, 186 tape entries and 70 native history, 6 tamper rejects. Not the complete App and no full match acceptance.
- [External independent temporal gate](https://github.com/Hubujiu/OpenSha/actions/runs/52210344074/job/161452550938) success: 3 actual synthetic native observer fixtures, 23 rejected mutations including 7 old-reader misses, 6 global holds. Receipt artifact has independent exact ID/digest. Not production approval.

The limited projection is precisely JSON bytes of players, zoneCounts, missingPhysicalIds, rng, rngState, globalId; the checker compares these observed fields exactly and emits individual SHA256 per checkpoint. It reports raw checkpoint divergence and clock discrepancy separately; it never calls these normalized fields strict replay. Actual aggregate:
`4a36656f2c8e20ab8089c3745cfadfed07cbe925:docs/tasks/noname/Native-Identity-Two-Seat-Actual-Observation.json` (blob 11df20e8091cea1746565d57e75b998a451c31b7; SHA256 17b31432f4d6ff95378df896a93bc2e0043358013715d5bfdf44b8f847b5ae43). Use only this public already-produced metadata receipt, not raw game state traces or media.

```sh
node supplement.mjs reviewed-scopes.json <external-base-pin> \
  reviewed-supplement.json <external-supplement-pin> <exact-original-aggregate.json> --require-production
REVIEWED_SOURCE_RUNTIME_SHA256=<external-base-pin> \
REVIEWED_SOURCE_SUPPLEMENT_SHA256=<external-supplement-pin> \
IDENTITY_AGGREGATE=<exact-original-aggregate.json> node --test supplement.test.mjs
```

Expected production exit2. Unit tests re-pin deliberately mutated copies for negative controls; self-repin is not independent review. No actual 5-seat, ranked, source full strict replay, physical/private/integration/proof or real audio/visual admission; no approval or main merge.
