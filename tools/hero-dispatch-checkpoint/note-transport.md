# Private note transport adapter (offline)

This module translates an independently verified original #77 snapshot into
#148's equivalent chunk archive, split into content-addressed note objects.
It retains the exact original #77 SHA256 and source sequence. No journal,
ledger, provider action or real latest-pointer writes are implemented.

Store the raw base64 string as the whole note value; any JSON wrapper must
also remain ≤45,000 characters (reject oversized serialized values before
writing). Each immutable object path is `objects/<SHA256-of-raw-bytes>`; object value
is canonical base64 of at most 32,000 bytes (42,668 characters), with a strict 45,000-character
read gate and margin below the observed 49,999-character note limit. Chunk manifests and large indexes are
split by the same algorithm; a bounded single root points to all necessary
objects. A gzip/base64 note is **not encryption**, and all objects, indexes
and pointers must remain in authorized private storage. Do not use GitHub,
public CI or shared artifacts for real snapshots.

```js
import {prepareTransport,stageTransport,recoverTransport,proposal,restoreTransport}
  from './note-transport.mjs';
const plan = prepareTransport(exactOriginalBytes, independentlyTrustedSource,
  {prior: independentlyObservedPreviousPointer, previousLegacyBytes});
// adapter.read(key): exact string, or null ONLY if confirmed absent.
// adapter.create(key,text): immutable create; caller must be sole writer.
// Never treat network/permission/uncertain read as absent.
const report = await stageTransport(plan, privateAdapter);
const verified = await recoverTransport(plan.pointer, privateAdapter,
  {expectedPrevious: independentlyObservedPreviousPointer});
const next = await proposal(plan, privateAdapter, freshlyReadAuthoritativePrevious);
// No pointer has been written. next is a proposal, not a CAS.
```

Source has `{sequence,legacySha256,streamId,mode}`; pointer adds
`rootSha256`. For the first migration set prior and previousLegacyBytes
to null ONLY after independently confirming that the private transport
stream has no earlier head; this does not assert an empty legacy history.
For later samples, supply the exact prior transport pointer and exact
original legacy bytes; the original #148 progress checker rejects
deleted/divergent history, and both original snapshot digests are checked.
The source sequence is not the transport-internal repack sequence. A
same-byte repack is not a journal transition.

Staging validates all objects locally before writing, reads each addressed
object, skips byte-identical existing objects and verifies exact readback
of new objects. Root is written last. Missing/corrupt/uncertain data stops;
retry only with the same independently verified plan, not by replacing
an existing object. A partially uploaded archive is not a valid head.
Objects may be physically saved in any order; content and order in each
descriptor are checked. No deletion or retention automation.

To publish the authoritative pointer, use the actual independent private
pointer and compare against the proposed expected previous. With a
single-writer note service, serialized read/append/readback may be used
by the coordinator under its existing exclusive ownership and recovery
rules; it is **not service-side CAS**. Do not publish on unknown or
changed prior state. Do not infer latestness from a valid root alone.
The caller must protect the independently authoritative pointer against
rollback and must recheck current admission/claim/guard before an already
authorized external action. The adapter returns externalExecutionAllowed
false and never writes the latest pointer.

Recovery requires the independently trusted source sequence and both
SHA256 values in the pointer, verifies every part and the complete #148
archive, then recreates the original canonical #77 bytes in exact original
entry order, including both state and seal. If original is noncanonical,
fail closed and retain the original backup. `restoreTransport` calls
unchanged #77 exclusive restore; existing destination is refused and an
unresolved guard stays blocked. Never restore into the production
directory as an experiment.

Public tests use 721 synthetic scopes and an in-memory simulated store.
Same-byte repack and true added-scope growth are separately measured.
Content addressing avoids rewriting identical object bytes, but grouping
shifts may change many gzip chunks; reuse is workload-dependent. Small
archives may need more requests than the legacy monolithic note. No claim
of external latency or storage CAS; no actual remote note integration was
tested by this repository workflow.
