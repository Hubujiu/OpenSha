# Private dispatch checkpoint chunks + ordered head

**Offline transport only.** This is not a batch-send adapter, claim planner,
ledger writer or new source of admission. #76's actual guard admits only one
unresolved scope and #73 confirms a single taskId/actionId per send. A provider
capability to accept every scope in a single send is not established. This
helper does not redefine, aggregate, loosen or bypass either contract.

It reuses #77's unchanged `captureJournalSnapshotFiles`,
`validateJournalSnapshotFiles` and legacy restore (same SHA-identified
source in #79). State and guard seal bytes stay exact. It compresses bounded
groups into separate gzip files, with a full manifest and ordered head.
A gzip archive is **not encryption**. Keep every file, even the head and
manifest, in the coordinator's separately durable authorized **private**
store. Never publish actual snapshots, journal IDs, provider receipts or
credentials in a Git repo, activity report or shared message.

## Read-only capture checkpoint, then separately publish

Stop other coordination writers while checkpointing and before any external
CAS/send. Capture acquires the existing global guard lock to read the exact
journal. This output is a *point-in-time proposed checkpoint*. No local file
can independently establish latestness after cloud rollback. Verify the
latest private store pointer and actual current guard/readback before any
external action.

For a first migration from an independently verified existing #77 snapshot,
supply the actual durable previous sequence and digest, and the exact
downloaded old snapshot bytes; do not compute your expected digest from a
possibly stale local file:

```sh
node tools/hero-dispatch-checkpoint/index.mjs capture \
 --journal-dir "$CANONICAL_JOURNAL" --archive-dir "$NEW_ABSENT_PRIVATE_ARCHIVE" \
 --stream-id "$FIXED_PRIVATE_STREAM_ID" --mode coordination \
 --previous-kind legacy --previous-sequence "$TRUSTED_SEQUENCE" \
 --previous-sha256 "$TRUSTED_LEGACY_SHA" --previous-snapshot "$DOWNLOADED_LEGACY"
```

For subsequent checkpoints, independently read/verify the externally
authoritative head first, then:

```sh
node tools/hero-dispatch-checkpoint/index.mjs capture \
 --journal-dir "$CANONICAL_JOURNAL" --archive-dir "$NEW_ABSENT_PRIVATE_ARCHIVE" \
 --stream-id "$FIXED_PRIVATE_STREAM_ID" --mode coordination \
 --previous-kind chunked --previous-sequence "$TRUSTED_SEQUENCE" \
 --previous-sha256 "$TRUSTED_HEAD_SHA" --previous-archive "$DOWNLOADED_PREDECESSOR"
```

The predecessor must be verified under the independently supplied digest,
sequence, stream and mode. The current file set must retain all predecessor
journals and seals; changes require append-only exact prior history and no
terminal rewrite or decreasing send attempts. A standard no-change capture
does not create another sequence. Legacy repack may preserve identical
journal bytes and advance only the representation; this is **not a new
journal transition**. Genesis requires explicit independent verified-empty
history evidence (sequence0, kind genesis, digest and `--genesis-confirmed`);
never use it to bypass actual prior work. The tool cannot authenticate that
external evidence itself.

The archive directory must not exist; chunk files, manifest and head are
exclusive mode0600 files (directory0700), with head written last. Partial
directory survives an interrupted write for inspection, is never auto-cleaned
or replaced.

Save all chunks + manifest + head (not just the head) to durable private
storage, then verify a complete readback. The proposed pointer contains next
sequence, previous kind/sequence/hash and exact manifest SHA. The consumer
must separately compare-and-swap the durable head against the actual
*independently verified* prior sequence/digest in the same stream. Do not
publish the new pointer if its predecessor moved, readback is incomplete,
or storage outcome is unknown. `publishProposal` is an offline helper that
checks that relationship and returns a proposed expected/next pair; it does
not write or establish the external CAS. After successful durable head CAS,
re-read its digest and current original journal state before executing an
already authorized side effect. No direct provider integration exists.

## Verify and recover

Supply the latest independently trusted private store pointer's digest and
sequence, never the value copied from the candidate archive itself.

```sh
node tools/hero-dispatch-checkpoint/index.mjs verify \
 --archive-dir "$DOWNLOADED_COMPLETE_ARCHIVE" --stream-id "$FIXED_PRIVATE_STREAM_ID" --mode coordination \
 --latest-sequence "$TRUSTED_LATEST_SEQUENCE" --latest-sha256 "$TRUSTED_LATEST_HEAD_SHA"
node tools/hero-dispatch-checkpoint/index.mjs restore \
 --archive-dir "$DOWNLOADED_COMPLETE_ARCHIVE" --journal-dir "$NEW_ABSENT_RECOVERY_DIR" \
 --stream-id "$FIXED_PRIVATE_STREAM_ID" --mode coordination \
 --latest-sequence "$TRUSTED_LATEST_SEQUENCE" --latest-sha256 "$TRUSTED_LATEST_HEAD_SHA"
```

The verifier checks file names, contiguous chunk index/order/size/digests,
bounded decompression, canonical base64 and exact file digests, sorted
complete file index/count, both state and sidecar via #77, and strict
separate simulation/coordination streams. Incomplete upload is rejected even
if head exists. Physical upload order may vary; manifest order and contents
must be exact. Restore converts the verified exact bytes internally to #77
format and calls its original exclusive restore. A derived legacy digest is
not a newly trusted external head. Existing destination is never overlaid.
A successful restore of an unresolved state still reports global blocked and
exit2, so stop and reconcile that exact scope; never resend or switch lanes
on a restored pending/unknown journal. The existing guard/claim CAS rules,
including fresh source, release and admission evidence, still apply.

## Limits and test

The raw target defaults to256KiB and may be chosen from32KiB to8MiB; an
individual larger entry gets its own bounded chunk (hard max8MiB raw);
the file-set total cap is512MiB/12000 files. This implementation validates
full file sets in memory, not streaming, and does not implement actual
remote head CAS, retention, encryption or cross-provider receipt attestation.
No startup with empty backup. It cannot detect a malicious caller supplying
an old digest as independently latest, bypassing the original guard, or
running multiple canonical coordination directories.

```sh
node --test tools/hero-dispatch-executor/guard.test.mjs tools/hero-dispatch-checkpoint/index.test.mjs
```

Scale fixture uses **synthetic simulation mode only**: 720 terminal scopes plus
one unresolved send, 1442 state/seal files, exact old monolithic capture
versus compressed archive and independent sequence-bound verification /
restore, guard pending/unique-scope checks, stale/rollback, partial or
corrupted chunks, duplicate/misordered chunks/files, terminal rewrite,
mode separation, missing seal and existing destination refusal. Logged
size/times are observations for that fixture, not production throughput,
actual cloud cost or tighter external storage limits. No real dispatch or
provider API activity.
