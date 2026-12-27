# Private checkpoint across cloud filesystem rollback

Use the same dedicated journal directory under #76. A filesystem snapshot rollback can erase a valid pending state without leaving an obvious local inconsistency. The global guard cannot establish freshness from local files alone. **Do not admit work or perform external side effects until the coordinator independently verifies the latest checkpoint**. A restored old checkpoint is not evidence of latestness.

Before each proposed external CAS or send, after the journalStep has persisted the pending state, capture the complete directory. Also checkpoint every confirmation, reconciliation and terminal transition before proceeding. Store the snapshot bytes AND exact digest in a separately durable authorized private store outside the rollback domain, with ordered receipt/sequence evidence; confirm readback and latest digest there. If the save or latestness is uncertain, stop. Never put journal contents/snapshots in GitHub, public reports, plan input directories or messages. Keep coordination and simulation private stores separate. This helper is offline; it does not upload, maintain a remote head, establish latestness, or authorize a provider call.

```sh
# Use a unique private output filename OUTSIDE the journal directory.
node tools/hero-dispatch-executor/snapshot.mjs capture --journal-dir "$JOURNAL_DIR" --snapshot "$PRIVATE_CHECKPOINT"
# Download the externally saved checkpoint and independently pin the latest SHA.
node tools/hero-dispatch-executor/snapshot.mjs verify --snapshot "$PRIVATE_CHECKPOINT" --expected-latest-sha256 "$TRUSTED_LATEST_SHA"
# During recovery stop all writers. Use an absent destination (parent must exist).
node tools/hero-dispatch-executor/snapshot.mjs restore --journal-dir "$RECOVERED_DIR" --snapshot "$PRIVATE_CHECKPOINT" --expected-latest-sha256 "$TRUSTED_LATEST_SHA"
node tools/hero-dispatch-executor/guard.mjs --journal-dir "$RECOVERED_DIR"
```

Capture takes the existing global lock while reading the exact state and seal bytes, refuses unknown/corrupt/unsealed/locked directories, and writes an exclusive mode0600 file (the manifest holds private contents). Nonterminal journal is exportable, not cleared. Manifest contains per-file exact length, SHA256 and base64; whole manifest SHA256 is supplied from independent private storage. Missing/duplicate/malformed/damaged entries, missing seal, unknown phase, empty manifest, unexpected file names and wrong digest are refused before restore makes a directory. Restore requires a new directory, never overlays an existing one (even empty), writes each file exclusive, and fsyncs before releasing lock. A failed partial restore retains evidence and lock for reconciliation. No automatic cleanup or resends. Recovery must use that restored directory as the sole canonical coordination directory once independently verified; never switch to a clean directory to bypass pending work. A valid snapshot can still be stale if the supplied digest is stale or was recomputed from the file itself. An initial provisioning without any previous work needs independently verified empty history, not an empty backup.

After restoration pending states still block other lanes. Resume exact scope only with independent original state SHA, plan SHA, current ledgers/provider receipts, normal admission and precise live capabilities. A pending action may already have occurred; inspect rather than repeat. The helper cannot protect from deliberate deletion, ignoring an external head, using wrong directories, a direct network bypass, or untrusted writers. No actual private journal, credentials, storage integration or external execution are included in tests.

```sh
node --test tools/hero-dispatch-executor/{index,real,guard}.test.mjs
```
