# Stage 2: serial page transaction simulation + producer handoff boundary

Independent continuation of exact stage-one commit `fd76e013090642c164e1f168ccae94430c60368f`. Adds #73 `3cd994ee6aa68b71f190896e4f2c79fef9715b99` executor and #72 `e52a80e8efdd6b08863b797d9cb1f53a7e0da6cb` three-candidate handoff **unchanged**. Previous planner, formal gate, rework and stage-one output remain intact. No actual admission service, task provider, roster/handoff Git writes, media requests or formal acceptance authority.

Re-run from a Git checkout with all stage-one pinned objects, plus:

```sh
git fetch origin 3cd994ee6aa68b71f190896e4f2c79fef9715b99 e52a80e8efdd6b08863b797d9cb1f53a7e0da6cb 256b495a24452823b34425c40dd9498a6971a438
OPENSHA_DISPATCH_GATE_ROOT="$PWD" node --test tools/hero-dispatch-executor/index.test.mjs tools/hero-dispatch-executor/real.test.mjs tools/hero-production-handoff/index.test.mjs tools/hero-production-smoke/stage2.test.mjs
node tools/hero-production-smoke/stage2.mjs > /tmp/production-stage2.json
```

The actual prior stage-one report SHA256 is checked byte-for-byte, and the original #71 simulated plan raw SHA256 is checked against its independent receipt. Simulated-only observations contain deliberately mock authorization/source evidence and mock Git refs; these are not real facts. Original stage-one format and actual evidence stay separate.

## Serial global boundary

The two coordination CSV files each have a **single global blob**. Even independently qualified pages cannot share a stale file CAS. The actual #71 input selects nine full pages / 15 exact versions; #73 `select` binds raw plan digest and stable scope taskId. For each scope, invoke the original #73 `journalStep` on a real private local temporary log (atomic persistence and SHA-256 CAS), verify persisted state bytes before applying simulated effect, and build two whole-file **pure in-memory CSV patches** using original `prepareCsvPatch`, preserving all other lines byte-for-byte and checking exact observed ref/blob. Only after both mock confirmed receipts does the local journal propose a `send`; the script injects a mock receipt only, checks no external execution allowed, and proves terminal replay is no-effect. No external side-effect adapter exists here.

After each completed scope the remaining prior proposal must fail because the in-memory global blob changed; then invoke the unchanged #71 planner pure function using fresh mock readbacks and remaining lane capacity. Each scope's stable task ID matches the original while the CAS claim binding changes. All nine finish simulation, 18 serial mock CSV patches, 9 mock send receipts, 8 rejected stale proposals; actual sends and writes both zero. This is process-control validation, not nine completed heroes.

**Any unresolved or locked journal globally stops all next-scope planning/CAS.** The wrapper checks all journal files before starting and before a fresh replan, not just the selected unit. A real persisted simulated roster-CAS-pending then unknown/reconciliation journal blocks starting another otherwise preparable group. Complementary actual-input synthetic controls reject missing current release, capability, source, authorization expiry, wrong/unknown admission and stale observations; failed/unknown second CAS and interrupted send-pending enter reconciliation, never auto retry. This is consistent with the separately verified #74 pressure test, not a new claim of service-side global locking. A real runtime requires a single trusted coordinator journal and independently verified service facts.

## Producer handoff boundary

Run #72 old fixed H4B-03 manifest on actual public Git objects: three producer candidates (谋甄姬 report-only without fabricated numeric summary, pending privacy followup; 谋夏侯渊 4 games/1,102 moves; 谋曹操 4 games/873 moves). `opensha-hero-production-handoff/1`, accepted false/formalComplete zero. Attempting to feed this producer output, even with a valid byte hash, into actual #70 pilot-index CLI fails the manifest binding; producer patch evidence never becomes a shared-candidate receipt or independent pass. Current actual identity/ranked diagnostic counts from stage one remain 49 observations / 34 unique IDs, 0 accepted.

Actual run [stage2-receipt.json](stage2-receipt.json) records raw output digest, all task IDs, journal state digests, before/after mock blobs, global and other negative decisions, and producer handoff summary. 22 original #73 tests +5 original #72 tests +2 new end-to-end tests = **29/29**. Stage1 is rerun and exact. No heavy compiler invocation. An explicit `--send` is rejected. No stale queue can grant live admission. No claims are written, media requested, tasks sent, or heroes marked passed. Do not automatically use simulated pending or `send` records to act later.
