# Offline production pipeline integration smoke

This is an independent dry-run against the exact current coordination snapshot `09523af7da093e94d98c7906faf096faf236aa09`. No external service/admission calls, Codex task sends, roster/handoff writes, media generation/fetch, or authority to approve a hero. This branch does not change main or the shared coordination branch.

## Components (unchanged)

- #41 `cf89f7466c3b8e28fa99640d2edabdfc5f427911`, `tools/hero-acceptance` and `tools/hero-matrix` exact source/test/snapshots. Source snapshot reports are historical, not current claims.
- #71 `a75f45a15aa17ef1f2d25caf551b1ffe9936a247`, `tools/hero-dispatch` unchanged. Read three pinned preflight batches, exact source/ledger and occupancy. It is a **proposal-only** tool; source-indicated classic eligibility is not runtime or release qualification.
- #70 `db19e60af40047411d97326def23c0fc7cbc59af`, `tools/hero-rework` unchanged. Actual historic pilot receipts are read through Git object paths (not a producer's fabricated gate result). Pilot mode is deliberately negative-only; for real production the module invokes #41 against trusted candidate/roster/delivery/receipt/evidence/trust inputs and independent approval.

The wrapper only calls those two public CLIs, validates their actual outputs and cross-checks the selected complete proposed groups/expected CAS rows against the independently parsed pinned roster and handoff. It never invokes an execution adapter. The report separately identifies the planning/claim proposal population and the historical acceptance population; a proposal is not a completed hero.

## Reproduce

Node 24.24.0, repository checkout with these Git objects accessible (normal authorized Git fetch, not a task/dispatch):

```
git fetch origin 09523af7da093e94d98c7906faf096faf236aa09 4d5a7f8818a6e0cbc9510f2f4c5373bc1a039a8f cf89f7466c3b8e28fa99640d2edabdfc5f427911 a75f45a15aa17ef1f2d25caf551b1ffe9936a247 db19e60af40047411d97326def23c0fc7cbc59af 5ef88e2beca6aa18fc5aafda52b66f092a15cf87 91ee298c75a7d6769b3ffd4b39b25ae726be7ac0 2cb5ddf92620842e34056e3e144a3e3e1fdb9c07
node --test tools/hero-acceptance/index.test.mjs tools/hero-matrix/index.test.mjs tools/hero-rework/index.test.mjs tools/hero-dispatch/index.test.mjs
OPENSHA_DISPATCH_GATE_ROOT="$PWD" node --test tools/hero-dispatch/real.test.mjs
node --test tools/hero-production-smoke/index.test.mjs
node tools/hero-production-smoke/index.mjs > /tmp/opensha-production-smoke.json
```

The final command emits the complete machine-readable proposal and rework work IDs/reasons; [receipt.json](receipt.json) is a compact actual run receipt including the raw output SHA256. The wrapper takes **no command-line options**, rejects `--send`, invokes only the original local CLI entrypoints, fails if a subprocess is interrupted or a required pin/condition fails, and compares repository status before/after. It creates and removes only ephemeral deliberately modified input files outside the repository.

## Actual smoke result

- Latest three preflight queues: 60 page groups listed, 47 source-qualified candidate groups, 13 hard rejects, 9 whole-page proposed claims (15 versions, including 6 non-target companion versions explicitly deferred; 38 capacity/occupancy-deferred groups). Both the blocked-admission snapshot and simulated availability yield zero actual dispatchable groups, zero real sends, zero ledger writes. The old P0 task is failed and not send-capable; Gan Furen independent source conflict is held. No fresh actual service admission is queried.
- Real historical Git receipts: 34 identity candidate versions and 15 historical-S12 ranked observations, all 15 ranked IDs overlap the identity set, hence **49 observations / 34 unique version keys**. 0 complete, 0 ready; 272 identity and 120 ranked hold jobs. Explicitly hold rights, portrait visual review, recording/listening/playback, mode qualification, and independent reviewer evidence. Historic ranked data is not current season eligibility. No approved file or actual audio/visual acceptance inferred.
- Existing components 53/53 tests passed, actual planner source test 1/1, new integration tests 2/2 (56 total). 17 integrated negative/safety checks: incomplete/stale/repeated occupancy, invalid permission, blocked/interrupted lane, existing occupied group, allegedly available admission still not dispatchable, modified pinned gate bytes, non-pinned branch ref; force-complete denial for both pilots, wrong candidate, modified roster pin, duplicate pilot receipt, wrong exact version/source path, changed receipt binding, exhausted attempts still unable to authorize pilot. A user-requested `--send` is rejected before any stage. The source module's own tests cover further queue/roster group/reuse/skill/acceptance negatives.

This is stage one of the production pipeline. A real executor/admission adapter, required fresh release/claim CAS and task receipt, interruption reconciliation, independent per-version acceptance, and licensed media still need their own complete verification. The decisions in this report must not be copied to actual claim state or used as production approval.
