# Historical ranked code-batch preflight (read only)

This is **not** the #71 page/media dispatch planner or the private scheduler.
It never claims a hero, sends a task, checks out a new tree, merges, runs proof,
or signs a release. It plans 2–3 already independently evidenced source
candidates on an exact common base. The first scope is historical ranked
program work only, not current/live eligibility or whole-hero acceptance.

```sh
node tools/code-batch/preflight.mjs tools/code-batch/fixtures/historical-chain.json /path/to/already-fetched/repo
```

Exit 0 means **eligible for human/coordinator batch review**, not merged,
verified here, or final acceptance. Exit 1 is a hold with reasons; exit 2 is
invalid/missing exact source. Use a prepared Git object store with every
declared head, parent/common base, registry revision, actual tested checkout
object and their trees/blobs present. This tool only reads exact Git objects,
does not fetch or resolve moving branch names. The two fixtures in this
directory pin the actual public source and the existing coordination
attestation registry. The separate lightweight verification workflow
explicitly fetches these fixed public objects for the fixture tests.

Inputs bind exact 40-character head/tree/parent, intended scope, version key
and revision, version-specific driver path(s), and explicit negative label
source. If the driver takes its exact version from a direct named imported
descriptor rather than a literal, declare driver/source/exportName; its
literal descriptor and source blob are checked and retained in the chain. Registry is a fixed commit/path/blob containing previously independently
recorded GitHub checkout attestations. The tool independently checks Git
commit/tree bindings, but doesn't re-query GitHub or re-execute a receipt;
discard stale or disputed attestations at consumer review. A source receipt
outside the intended mode (e.g. fully verified identity50 or isolated
partial Sima Shi) is displayed honestly and is not a complete rank receipt.

Output includes actual per-step diff files, shared paths needing review,
direct-parent topology, declared/observed classic/version-page collisions,
and explicit added/changed/removed Game, Pilot and status names/numbers.
Static Lean import reverse reachability is an **upper bound**, not a Lake
build action count, wall time, or dependency proof. State keys and literal
negative labels are targeted source extraction, not an exhaustive semantic
checker: dynamic flags, generated IDs, timing, behavior and other implicit
collisions still need manual review and actual verification. Sibling overlap
requires manual integration; a previously ordered history chain merely
demonstrates retained source/driver labels, not an action to merge.

For every proposed final cumulative tree, preserve all old/new per-hero drivers
and negative controls, rerun legal actions/terminal games/prefixes/restores
and formal negative checks from actual inputs, then run the unchanged
`node tools/ci.mjs code proof` once on that exact cumulative final head.
If a driver changes, refresh its scoped evidence; if a batch fails, isolate
the failing candidate and rerun final acceptance. Never reuse old proof
results as certification of a new tree. Media/voice rights/actual playback,
Windows-native acceptance and independent whole-hero review remain separate.

The historical chain fixture is three exact already verified source heads:
Sun Liu, Cao Xiu and Chen Qun. The hold fixture deliberately tries the latest
real verified **identity50** Yang Fu standard #138, and two real independently
tested but partial Sima Shi variants (self-Jinglue, non-lord Baiyi) from distinct
trees as if they were a rank batch. It must reject scope/topology/overlap/page
collisions and not falsely mark their existing source proof unverified. A
separate test uses the actual previous Yang head lacking an exact attestation.
