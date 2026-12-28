# Source-bound physical suit, color and number read queries

Independent stacked experiment on #204, unchanged original #204 and #209.
Source Noname 8bacf20aa4be118c50b573678a53b12bf7e34280; actual target
native base b4d4f4d220772b09362a5d91a15752358bebba99 /
625874c3a23bdf984891e8ad59e27e9ff52ce360. No state mutation, no new
skill registration, no asset download or publication.

The trusted host creates
`createPhysicalAttributeReadQuery(api,readMatch,authenticatedViewer,matchKey,
secretHex,trustedFaceBindings,scope)`. It delegates actual card visibility
and immutable snapshot authorization to the exact #204 physical token
query capability. It never performs global hidden physical ID lookup.
Only a visible token belonging to the current authenticated viewer,
match and revision can query printed attributes. Source scope must be
independently established by the host, never supplied by the source
skill/request:
`{schema:"noname-printed-physical-face/1",sourceCommit:8bac...,noRawFaceMutation:true,noExplicitColorOverride:true}`.

The three request shapes are `{op:"get.suit"|"get.color"|"get.number",
card:CardRef,player:false}`. Explicit false is mandatory: original
`get.suit` and `get.number` otherwise call owner modifiers, including
owned e/j cards, and `get.color` may use an explicit `card.color` override
before raw suit. Virtual/multimaterial cards, unknown/unsure, source
face mutation, special zones, unproved modifier context, and hidden,
stale or foreign tokens all HOLD. No guessed fallback or coercion.

Each trusted binding is an independently verified source-list tuple
`{id,sourceCommit,sourceBlob,listIndex,sourceCardId,suit,number,nature}`.
The adapter validates matching native physical ID, printed suit/rank and
nature, supported fixed source and unique source list index. The tuple
slot is not reused for another native physical card. Source bindings
are host-side evidence, not arbitrary self-asserted inputs from skill code.
Without a binding, result HOLD (including any native deck entry without
exact compatible upstream tuple or exhausted multiplicity).

Actual frozen GPL source methods from `get/index.js` (2aa678d3...) and
static suit/color declarations from `library/index.js` (7f87dd7b...);
original card initialization assigns suit/number/name from the input tuple
(`library/element/card.js`, f1018210...). Exact raw standard/extra
card definitions and list tuples are parsed from the pinned source AST.
The oracle joins physical cards by explicit source definition identifier,
type, suit/number/nature tuple and availability; a translated label only
locates a unique eligible definition, never infers attributes or
establishes equivalent full deck ordering or skill semantics. Missing,
ambiguous, or exhausted tuples held. Actual source methods execute only
in a trusted offline minimal DOM-shaped fixture; no full upstream game
or arbitrary skill code is executed. Card modifier hook is an explicit
synthetic control, not a claim of coverage of real source skill mods.

Actual target native games, read-only snapshots, cold restore and hidden
token controls compare original method values; source fixture separately
demonstrates owner modifiers, explicit color override, unsure and virtual
multiple cards. A repeated comparison is not a covered source occurrence.
Run:
`node --expose-internals tools/noname-native/attribute-read-query-probe.mjs SOURCE_BARE_REPO NATIVE_CODE_CHECKOUT`.

## Reusable binding manifest

`node --expose-internals tools/noname-native/attribute-read-source-bindings.mjs SOURCE_BARE_REPO NATIVE_CODE_CHECKOUT NEW_OUTPUT`

The generator reads only the two exact static GPL source card declarations
and the fixed native standard deck, verifies Git object hashes and current
native checkout, and writes a fresh public source-metadata JSON (no player
hands or game state). Independently pin its raw SHA-256. The exported
`readPhysicalFaceManifest(bytes, independentlyPinnedSha256, nativeCards)`
validates exact source/base/deck fingerprint, complete physical inventory,
unique binding slots, and hold states before returning a trusted immutable
binding map. The workflow runs both generator paths and requires exact
byte-for-byte agreement; source/manifest digest and swapped deck negatives
must fail. This does not grant a production source context.
