# Cross-lane readiness: static source, compiler, registry, historical native and media

This read-only aggregator joins the independently generated **private** catalogs by exact pinned bytes. It does not implement a second importer or compiler and never modifies a registry, starts a game, plays a recording or claims whole-hero acceptance.

The current six inputs are the independently audited catalog, registry importer, compiler corpus, static media index, historical native join, and the lowering receipt used by that historical join. Supply each private local path plus an independently verified pin-set JSON and its SHA256. The committed receipt contains the input hashes and aggregate counts, not private input rows or copyrighted assets.

```sh
node batch-admission.mjs PINS_JSON PINS_SHA256 CATALOG REGISTRY CORPUS MEDIA HISTORICAL LOWERING PRIVATE_OUTPUT
CATALOG=... REGISTRY=... CORPUS=... MEDIA=... HISTORICAL=... LOWERING=... node --test batch-admission.test.mjs
```

All 2,589 canonical hero IDs and registry profiles must match. Visible names are compared using Unicode NFC only for the independently produced inventory; registry retains the original codepoint string. A raw normalized-name-only difference is counted separately, never used to merge identities.

Every exact top-level skill must match independently parsed path, blob and property-span SHA. Nested definitions are distinct by qualified ID, parent and source-property hash. The count and source file for every nested parent must match the independent AST; collisions cannot be flattened or promoted. Known core engine skills are classified separately from the compiler's character-pack corpus. Syntax acceptance requires the exact `opensha.skill-ir/2` schema and its source-property SHA, not a name or a historical implementation. A historic `/0` lowering/native comparison does not upgrade to `/1` or `/2`; the IR schema and canonical fingerprint must be checked independently.

In this snapshot one hero has all printed skills pass syntax-only (the upstream SP Le Jin). It is still held because there is no current IR native proof or real Noname source-runtime differential. Two actual historical-native rows remain /0 evidence, not source-runtime acceptance. Static voice candidates, a user rights statement and actual audited playback are separate. Media source character blobs and printed/death rows are matched, but no static candidate is approved. The separate voice gate can eventually supply exact actual non-synthetic playback receipts; this version intentionally refuses to consume self-claimed approval flags.

The final readiness fields are fail-closed in this snapshot. Future producer-backed current-IR native and actual upstream differential receipts, formal full-game restore/negative proof, exact registry scope, and independent media/rights/portrait/dialogue/whole-hero signoff must be added as independently reviewed adapters. Do not change whole-hero status merely because all compiler syntax or static media routes exist. The user-approved pinned source defines canonical rules; old 54 and 1010 remain legacy comparison only.
