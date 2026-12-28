# Typed native read query adapter (bounded experiment)

Pinned target: OpenSha b4d4f4d220772b09362a5d91a15752358bebba99 /
625874c3a23bdf984891e8ad59e27e9ff52ce360; source Noname
8bacf20aa4be118c50b573678a53b12bf7e34280. Independent code only; no assets;
this does not register a skill or prove general Noname equivalence.

`createReadQuery(api, readMatch, authenticatedViewer, matchKey, secretHex,
trustedTypeBindings)` is a **trusted server-side capability**, never a
browser-side state API. The caller authenticates viewer, derives the per-match
secret, supplies the actual native match getter and separately validates
physical-ID type bindings from exact source material. Use a fresh capability
for each immutable native snapshot. An old snapshot rejects on a new state.
The adapter indexes only native own/public perspective and returns opaque
physical tokens, scoped to match, viewer and revision. They confer no transfer
or action authority. A foreign/hidden/stale/guessed/malformed token has the
same hold result. No full state or hidden values are returned. A new capability
on an exact cold-restored state has identical tokens for previously visible
entities of the same authenticated viewer/key/match.

Supported narrow query signatures (typed hold rather than guessed output):

- `player.countCards` with `seat,zones?:string`: base h/e/j combinations,
  repeated zones deduplicate; default h. Other seats expose only unfiltered
  count; not hidden hand identities or predicates.
- `player.getCards` same zones, but foreign hand listing held; visible card
  refs in native custody order, explicitly not original DOM order. Callers
  depending on source DOM ordering must specify `orderSensitive:true` and hold.
- `filter:{type: "basic"|"trick"|"delay"|"equip" | same[]}` only public
  equipment/judgment, and only if exact physical type evidence binds each
  tested native card ID. Other filters, callback/dynamic, hand/name/suit/color/
  number/modifier contexts held. Original `get.type` on a hand card invokes
  `get.name` and may run cardname modifiers; no printed-face shortcut.
- `get.owner` with a scoped visible physical token, only normal custody;
  nullable seat matches source undefined for publicly unowned discard/market.
  `method:"judge"`, transient judging/destiny unknown and held.
- `get.position` visible h/e/j/discard and native public market only;
  `ordering:true` distinguishes market o from default d. Other native
  resolving/veil/hidden/deck/expansion/cargo held; no global hidden ID lookup.
- `get.type`, `get.type2` exact physical token, `player:false` explicit
  no source cardname modifier. Default player held for hand. Conventional
  type distinguishes delay from trick; type2 (or method trick) folds delay.
  Type derives from native physical family (not translated label guessing)
  and requires an independently retained source type binding **by physical ID**.
  Unsupported source face, unknown family, effective virtual card, modified
  card context, and custom deck or nonordinary state do not become defaults.

Real source oracle: actual GPL source methods from fixed `apps/core/noname/
get/index.js` (blob 2aa678d3d8be792ec9972784fe00c9f9192797b5),
`library/element/player.js` (4351b4824b6c4b7128d1009d9c981271734c78fe),
`apps/core/card/standard.js` and `extra.js`. Original methods are extracted
from AST only after verifying the exact original Git blob SHA; execution is
only a trusted offline test over minimal DOM-shaped seats/cards, not running
arbitrary skill code or full upstream bootstrap. The source fixture explicitly
models no ordinary modifiers for physical raw type, and separately proves
a source view-as/cardname modifier changes default hand type, glow special,
removing and disabled/empty equipment. Probe checks real current target
standard native game actions, valid states, cold save restore and privacy,
using actual source method outputs and actual source card declarations only.
Fixture labels select exact, unique declarations for the oracle rather than
infer type by labels; ambiguous or missing declaration held. This is not a
source deck/order equivalence proof. Existing #187 real browser native DOM
fixture independently supports the source semantics; not reused as a claimed
new native state result.

Run: `node --expose-internals tools/noname-native/read-query-probe.mjs SOURCE_BARE_REPO NATIVE_CODE_CHECKOUT`.
Workflow hydrates only pinned code, no image/audio bytes. Receipt is logged
as aggregate only, never raw hand IDs, private values or match secret.
