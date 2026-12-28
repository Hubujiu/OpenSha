# Source runtime admission (scope evidence, not equivalence)

Original scope classifier for the direct Noname runtime route. It consumes a reviewed, exact-byte-pinned projection of actual GitHub CI job results and immutable existing receipt identities. It does **not** execute Noname, claim an arbitrary GitHub log is authentic, import the scheduler or implement a game. No histories, rule bodies, captions, art or audio are copied into this directory.

The review projection `reviewed-scopes.json` is evidence metadata, not a test fixture claiming production behavior. It refers to the actual source at 8bacf20aa4be118c50b573678a53b12bf7e34280/tree295b698d6407be077fbb1d3b25c6d5237e4f1490. Root independently reviews the exact manifest SHA256 (passed from outside the manifest); a caller recomputing a hash after editing is not an independent review. Each row carries separate candidate and observed checkout tree, CI run/job and conclusion. Original scheduler/observer receipts are referenced by ref/path/blob/raw SHA256; bounded RNG row references the actual emitted receipt digest; terminal row references actual failed CI log observations. The module-import row is a workflow-backed feasibility test, not full startup. These are different candidate scopes, not combined into one global execution.

## Evidence reproduced by reading actual completed jobs
- [Import job 161444811692](https://github.com/Hubujiu/OpenSha/actions/runs/52207963917/job/161444811692): browser emits NATIVE_IMPORT_OK; no complete App.
- [Browser scheduler](https://github.com/Hubujiu/OpenSha/actions/runs/52208499513/job/161446532015) and [Node isolated scheduler](https://github.com/Hubujiu/OpenSha/actions/runs/52208038423/job/161445058668): two actual 3-scenario runs exactly paired trace; synthetic skills/seats/scripted input. Not 3 full matches.
- [Observer](https://github.com/Hubujiu/OpenSha/actions/runs/52209456121/job/161449670116): same original scheduler trace before/after. Owner-specific synthetic private projection, no public disclosure. Not proven against global hostile host or real physical state.
- [RNG/clock replay](https://github.com/Hubujiu/OpenSha/actions/runs/52209623754/job/161450240371): 94 bounded entries, 14 random, 3 clock, 5 source publications, actual full GameEvent and Manager classes plus limited source functions; not full game or scheduler.
- [Actual source App attempt](https://github.com/Hubujiu/OpenSha/actions/runs/52209231752/job/161448929775): source materialization, locked dependencies and browser setup all succeeded. Two native identity games with 2 seats and user-like initial UI actions then actual AI reached over=true. Same requested seed gave **different** observed terminal-window hashes/event counts/RNG calls. The run exited 3 and failed replay. No authoritative onover, complete initial state, full history, legal input tape, or complete state replay. Thus preserve two terminal observations and explicit failure of bounded replay; neither erase observed progress nor relabel failure as complete play.

## Run

```sh
node tools/noname-runtime-admission/admission.mjs \
  tools/noname-runtime-admission/reviewed-scopes.json <externally-reviewed-sha256>
REVIEWED_SOURCE_RUNTIME_SHA256=<externally-reviewed-sha256> \
  node --test tools/noname-runtime-admission/admission.test.mjs
node tools/noname-runtime-admission/admission.mjs \
  tools/noname-runtime-admission/reviewed-scopes.json <externally-reviewed-sha256> --require-production
```

The last command **must exit 2** even when all scoped evidence is valid. Scope fixture validation passing is not a production admission. Unknown fields/types, missing inputs, mismatched sources/tree, impossible scope promotion, contradictory terminal replay, same-name/trace substitution across scoped runs fail closed. Mutated re-pinned fixture tests are negative controls, not independently authorized evidence.

Future receipts of schema `opensha-source-full-replay-review/1` may be submitted through `fullReplayReviews` with exact source, candidate/checkout trees, successful actual CI, explicit 5-seat identity or separately eligible ranked configuration, independently verified identity of reviewer and raw verifier, two actual original module runs, one observed original onover each, and immutable initial state, full normalized history, legal input tape, RNG/clock tape, state transition and authoritative result digests. Raw trace and restore evidence digests are distinct from these normalized digests. Presence/equality only validates structural shape; current output remains HOLD until the independent raw verifier and authentication are implemented and audited on real evidence. The tests include a synthetic shape solely to verify that it cannot upgrade admission, plus divergent/missing/incorrect-mode checks. No actual five-seat or ranked full replay has been admitted by this tool. Future raw verification should use independently reviewed mode/seat config, authoritative result, true legal UI/command input record, full source history, terminal and restore, negative operations, opponent privacy and physical movement, then separate formal proof and per-hero media/rights/signoff.

This tool does not approve deployment, main merge, hero acceptance, access to copyrighted media, or physical speaker playback. It is independent of #180 and must not be used as a substitute for actual replay tests.
