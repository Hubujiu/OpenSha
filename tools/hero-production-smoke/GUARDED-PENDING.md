# Guarded stage-two source checkpoint — integration regression pending

Source only: exact ten executor additions/modifications from 06e747d2a0147687b517e815e3ddcbd3bf3a12af (#77, includes #76) over 73eca59a0e06d0e09fca7c2f1148dd3f09ad7caa. All other smoke files remain the original fixed bytes, including historical receipts. Producer #77's own test report is not a regression receipt for this composite tree.

After two independent Dot cloud transport disconnections, the composite smoke test's actual exit is unknown. No passing result, no actual sends/writes, no hero signoff claimed. The source checkpoint preserves the exact runnable inputs for the next independent recovery.

Run with all pinned Git objects available in your own checkout, with no external adapter:
```sh
OPENSHA_DISPATCH_GATE_ROOT="$PWD" node --test --test-concurrency=1 tools/hero-dispatch-executor/guard.test.mjs tools/hero-dispatch-executor/index.test.mjs tools/hero-dispatch-executor/real.test.mjs tools/hero-production-smoke/stage2.test.mjs
node tools/hero-production-smoke/stage2.mjs
```
The old stage2 receipt pertains only to its historical exact source. Do not relabel it as guarded/snapshot integration proof. The new test needs fresh real local execution and a separately bound output SHA.
