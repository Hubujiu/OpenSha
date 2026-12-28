# Static visible physical card condition queries

Stacked independently on #213 and #204; original branches unchanged.
Source Noname 8bacf20aa4be118c50b573678a53b12bf7e34280. Target native
b4d4f4d220772b09362a5d91a15752358bebba99 / 625874c3a23bdf984891e8ad59e27e9ff52ce360.

Trusted host entry `createStaticCardFilterQuery(api,readMatch,
authenticatedViewer,matchKey,secretHex,trustedFaceBindings,scope)`.
The source binding map must come from independently pinned #213's
manifest and exact native deck. Query scope is not a user or skill
self-assertion: host establishes independently
`{schema:"noname-printed-physical-face/1",sourceCommit:8bac...,
noRawFaceMutation:true,noExplicitColorOverride:true,
noOwnerSuitNumberModifiers:true}`. The last condition is required for
suit/color/number predicates, because original Player.iterableGetCards
calls those getters with implicit owner modifiers. Unknown source
modifier context never silently uses printed values.

Typed normalized operations `{op,seat,zones?,filter?,orderSensitive?}`:
`player.countCards`, `player.getCards`, `player.hasCards`,
`player.hasCard`. Original `hasCard(pattern,position)` arguments
are reversed relative to `hasCards(position,filter)`; the lowerer
must preserve that shape, never infer from method name. All use the
same original `iterableGetCards` semantics. Unfiltered count/has
delegates #204 (public hand count only for foreign hands). Unfiltered
listing delegates #204's visible cards and retains native custody
order, **not original DOM ordering**.

Filtered operations are restricted to public e/j physical entities:
- Noname exact internal card ID string or array thereof (not names in
  display language, not guesses; unknown ID held).
- Literal plain object with `name`, `type` (basic/trick/delay/equip),
  `suit` (spade/heart/club/diamond), `color` (red/black),
  `number` (integer 1–13). Scalar or homogeneous valid array; object
  semantics are conjunction across fields, membership within array.
  Empty arrays match nothing. Empty object, coercive values, unknown
  keys, arbitrary callbacks, dynamic filter object, and nonliteral
  expressions outside the explicit compiler whitelist held.
- No filtered hand access even for owner: original default get.name
  can invoke cardname modifier; no foreign hidden content predicates.
  s/x/special zones, source DOM order dependency, virtual/effective
  name and converted judgment (`viewAs`/native d.as) held. A source
  unknown/missing exact physical tuple in selected e/j holds the
  entire query, even if some other candidate matches; never return
  a guessed false or partial list.
- All name filtering requires independently bound exact source
  internal identifier, all types source declaration + native family,
  raw attributes #213 source/native exact tuple and explicit scope.
  No physical hidden ID lookup and query output cannot authorize
  movement/actions.

Actual original source methods `Player.iterableGetCards/getCards/
countCards/hasCards/hasCard` and source `get` getters are extracted
from pinned GPL source blobs after exact object verification. The
oracle compares original methods on minimal DOM-shaped fixtures
against actual legal native matches/snapshots/cold restore, with
16 separate static predicate shapes, positive/negative existence,
counts and card-set membership. Source-only fixture demonstrates
native conversion name semantics would be ambiguous: in source
j a card may have viewAs "lebu" but raw physical type basic; actual
implicit source suit/rank modifiers change filtering results. No
complete upstream game bootstrap or dynamic skill modifier proof is
claimed. No source occurrence is automatically approved because its
literal syntax matches; exact state/context and skill proof still
required.

Run `node --expose-internals tools/noname-native/static-filter-read-query-probe.mjs SOURCE_BARE_REPO NATIVE_CODE_CHECKOUT`.
No image/audio access, state mutation, full production registration or
publication.

The oracle runs the actual pinned `Game.checkMod` method as well (game/index.js blob 4104a4ef8ca604094676ee3479e897dfd142ff3c). Source fixture no-mod uses an empty modable-skill list; the explicit synthetic modifier fixture uses a single test-only skill. This preserves original variable-arity owner-mod arguments instead of assuming a fixed signature. Initial mismatches in a synthetic modifier shim were not accepted by weakening production gating.
