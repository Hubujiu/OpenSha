# Noname portrait acceptance queue

This is a metadata-only, stateless reducer. It is not an art generator, asset
downloader, or replacement for the existing claim/dispatch ledger. Use the
source-only portrait index from #179 and the exact canonical registry. The
style policy is separately pinned (name, specification SHA-256, and exact #179
profile). The task key is the SHA-256 of the canonical task record, including
canonical ID, package/internal ID, source commit, exact base path/blob, profile
and style version/specification hash. Two characters sharing the same source
file still have independent tasks, even if their names also match.

```sh
node tools/noname-portrait/noname-portrait-queue.cjs INDEX INDEX_SHA \
  REGISTRY REGISTRY_SHA POLICY POLICY_SHA JOURNAL JOURNAL_SHA NEW_PRIVATE_QUEUE
```

Each SHA is independently supplied by the coordinator for an already verified
input file, not calculated by the candidate producer and accepted as truth.
The private policy has schema `opensha-portrait-trust/1`, style
`{version,specSha256,profileId}`, and `signers` mapping signer IDs to
`{role,principal,publicKey}` (Ed25519 SPKI PEM). Each role owns its own trusted
key/principal. No keys or authorities are installed by this tool. Key ownership
and actual grant scope must be established outside this reducer, and the
coordinator must preserve its trusted latest journal digest to prevent rollback.
The schema of a journal is `opensha-portrait-evidence-journal/1` with `events`.
Events have schema `opensha-portrait-event/1`, taskKey, stage, attempt,
verdict, signer, predecessor (prior complete event digest or null), payload and
base64 signature over UTF-8 canonical JSON of every field except signature.
The canonical algorithm recursively sorts object keys; arrays retain order.
Exact duplicate signed events are idempotent; forks, wrong task, stale
predecessor, role reuse, invalid signature, wrong inputs and stage skips reject
the manifest rather than partially publish it. No automatic dispatch.

Stages and corresponding independent roles:

1. reference-rights / rights: document digest, grant ID and scope for local
   reference and style adaptation, not implicit GPL media rights.
2. reference-hash / reference: actual local reference hash, exact Git blob and
   prior grant. References must have been lawfully supplied.
3. artifact / producer: resulting file hash, reference hash and pinned style
   spec hash, actual creation. The reducer does not create or read files.
4. geometry / geometry: exact successful #179 receipt with actual (not
   synthetic) input, separate local review grants, matching identities and
   dimensions/slot. Geometry alone is not visual acceptance.
5. visual-review / reviewer: #179 nine independent visual checks, matching
   reference/candidate/geometry digest and reviewer signer ID. No self review.
6. distribution-rights / distribution: separate document and grant for
   distribution of the derived asset, specifically covering underlying
   reference adaptation redistribution and exact resulting asset.

Receipts are assertions from separately trusted authorities, not mathematical
proof that a human actually inspected the original or owns its rights. No
trusted roles, no approvals. A missing/failing stage remains HOLD; missing
source cannot accept any receipt. Signed failure codes and history persist.
A stage allows at most three manual attempts; geometry/review may explicitly
sign a manual artifact rework after failure (at most two reworks), superseding
old candidate/geometry/review evidence and invalidating their stale suffix.
No automatic retry, generation, dispatch or download is performed. Even
`portraitEvidenceReady:true` only describes a complete signed portrait chain;
formal hero acceptance remains false. Publication requires separate project
approval. The tool reads only its four JSON inputs and writes a fresh private
manifest, not any image or audio.

## Verification

Node built-in tests include signed **synthetic structural** fixtures with
ephemeral test keys (not trusted production authorities). They exercise
state transitions and are not real portrait evidence. No fixtures are acquired
from any external copyrighted media.

The actual private index rebuilt from the source-only Git cache with
`GIT_NO_LAZY_FETCH=1`, no image bytes: SHA
`6a0fd32df0c7f779667de651058396cfbfbf2098f3784a3224b177e65f6a0f53`.
Registry SHA
`050fcff9694a101857607bb57584b234e1996a1fa40d2c4a154c256dc169ca41`.
Set `ACTUAL_PORTRAIT_INDEX` and `ACTUAL_CANONICAL_REGISTRY` for additional
private actual-input test. Local 7/7: 2,589 unique task keys, actual 701-row
subset, reverse-order input deterministic. All 2,558 reference-path candidates
hold for rights and 31 missing base images hold for source, zero media reads,
zero formal acceptances. Actual queue structure digest
`87878021c95174393186a23ff41887114187438aacde8f11d6cb82c50a279407`
under the test-only style spec hash (not a production style approval).
Hosted short CI runs just the six source-independent structure tests.
