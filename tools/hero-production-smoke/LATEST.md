# Metadata-only refresh – exact, read-only receipts

Pinned coordination 1e7232d5b5b0aca2638434ebf04288ca5f8de5e5 updates only three queue files (13 alternate-source records and 3 summaries). Roster unchanged. The historical blocked occupancy is rebound for comparison, not a fresh real admission. Prior stage 2 9cbc0516533fd1df0d98485d14299376e10ac1cf output reproduced byte-for-byte (SHA256 607e5716f43c77706e32d3225129106fa9e8b8691b9a0b4c2e8fc591033c1070). Its original adapter is executed from that pinned source, not relabelled.

Latest handoff adapter 888bbedfd7ab42688a16aceb40cdf5e63a6edca8 ran read-only discovery against pinned #61 and #68 source. #61 two producer candidates, 郝昭 held; #68 four matches/727 moves/7 negative cases, a skill slice only. Both outputs rejected as pilot indices by the formal rework CLI. No real dispatch, ledger writes or formal completion.

Run (repository must contain the named pinned Git objects):
```sh
node --test --test-concurrency=1 tools/hero-production-handoff/index.test.mjs tools/hero-production-handoff/discover.test.mjs tools/hero-production-smoke/latest-readonly.test.mjs
node tools/hero-production-smoke/latest-readonly.mjs
node tools/hero-production-smoke/stage2.mjs
```
13/13 targeted tests passed; the latest read-only output is recorded in latest-readonly-receipt.json, SHA256 15e6dcafe6030d819a8692c934574ff291700976f4d3447e1b1ea06865763067. Same 47 candidates, 13 hard rejects, 9 proposed full groups/15 versions, 0 dispatchable, formal complete 0. Old claims are not reusable against new snapshot; task IDs remain stable.
