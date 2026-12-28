# Unified Noname read-only capability registry and router

This independent integration preserves the exact tested #204/#213/#218
adapter blobs and imports only #209's exact adapter/receipt blob. It does not
modify original proof branches or game engine.

- Machine registry: `tools/noname-native/read-capabilities.json`
  schema `opensha-noname-read-capabilities/1`. Each declared operation
  specifies original method/overload, normalized input fields, route,
  source/native revision, scope, result type, held contexts and exact prior
  candidate source/receipt blob and CI job. Nineteen bounded operation
  domains, twelve explicitly held domains. Unknown operation is held.
- `describeReadCapability(op)` returns a bounded **shape candidate**
  or hold reason, **not** an admitted source occurrence, skill or proof of
  the whole source API. Literal shape matches still need independent source
  context, verified native state and correct use semantics.
- `createNonameReadRouter(api,readMatch,authenticatedViewer,matchKey,
  secretHex,trustedEvidence)` is the sole normalized trusted-host query
  entry for this experiment. `readMatch` must return actual current native
  match. The host separately establishes exact source/native code/tree,
  verified scope and authenticated viewer (not from a skill callback).
  Queries carry only a declared `op`/allowed normalized fields. No arbitrary
  JS, supplied native state, viewer claim or production authorization
  crosses this boundary.

Trusted evidence:
```
sourceCommit: 8bacf20aa4be118c50b573678a53b12bf7e34280
nativeCommit: b4d4f4d220772b09362a5d91a15752358bebba99
nativeTree: 625874c3a23bdf984891e8ad59e27e9ff52ce360
physicalManifestBytes?: independently retained exact #213 public metadata
lifeScope?: independently established source life context (#209)
printedScope?: independently established source raw face/context (#213/#218)
```

The known physical manifest raw SHA-256 is pinned by registry:
`066cc7615e0414433c5be37f0b1597dec1779bdb6c5c78dfb05b94116fe4a670`
(actual exact deck fingerprint and 161/162 bindings).
The router uses #213's loader, not an untrusted supplied manifest digest
or arbitrary caller-provided card type/name mapping. Missing/invalid physical
manifest holds dependent queries; independent unfiltered h/e/j count and
visible set/owner/position can still run with valid native/source revision.
Exact scope evidence is independently supplied by trusted host; it is
not manufactured by this tool. Physical type/type2 and attributes are
deliberately narrower unified overloads requiring explicit player=false
and verified printed face scope.

All four existing adapter lanes are called directly, with a shared
authenticated viewer and immutable snapshot. A token produced by visible
getCards is consumed by get.owner/position/type/suit/color/number without
guessing global IDs. Cross-viewer/hidden/stale tokens hold. The router
returns status/result augmented by bounded capability proof references and
explicit `sourceOccurrenceApproved:false, productionEligible:false`.
No mutating action or raw global state is returned. Role and face context
remain separate. The original hasCard(pattern,position) argument order
is explicitly recorded, unlike hasCards(position,filter); a source IR
compiler must use this normalized contract, not rely on ambiguous strings.

Combination proof checks the exact five prior code blobs and four original
receipt blobs, their actual candidate/run/job pins, and replays a concise
actual native game probe against the existing adapters. It exercises every
registered domain, cross-lane physical token use, exact source manifest,
missing/wrong manifest, explicit source-context hold, default modifier,
foreign hand, unknown signature, cold restore and stale snapshot.
This is a combination test of previously independently verified source
method adapters; it does not re-run their full original fixture corpora or
claim source runtime parity. No production occurrence is admitted.

Run with Node 24 (including internal AST parser used by the existing
source-only manifest helper):
`node --expose-internals tools/noname-native/read-router-probe.mjs SOURCE_BARE_REPO NATIVE_CODE_CHECKOUT`.
No network is used by the router; CI hydrates only exact licensed code
source and static card declarations, never images or audio.
