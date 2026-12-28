# Native public life/status queries (bounded source adapter)

Source Noname 8bacf20aa4be118c50b573678a53b12bf7e34280. Target public
identity state at b4d4f4d220772b09362a5d91a15752358bebba99, tree
625874c3a23bdf984891e8ad59e27e9ff52ce360. Separate from the physical card
query lane (#204); no native state mutation or production skill registration.

Trusted host entry: `createRoleReadQuery(api, readMatch, authenticatedViewer,
sourceScope)`. The source scope must be independently established by a
trusted source/host compatibility boundary, not supplied by an arbitrary
skill callback or request. Supported scope is
`{schema:"identity-visible-life/1",noOutOrRemoved:true,noNoHp:true,
logicalLinkKnown:true}`, ordinary public identity with a fully selected
visible character, no training/contest/custom rulepack, no concealed or
dual general. Absent/unknown source scope and stale native snapshot HOLD.
The adapter uses actual native perspective; it does not return roles,
hidden skill lists, hands, arbitrary storage or global state.

Supported typed operations `{op,seat}`, optional boolean `raw` only
for HP:

- `player.isIn / isAlive / isDead`: under exact no-out/no-removed context,
  the source does not mark a dying role dead. The native dying state remains
  in/alive. Never infer general `isIn == isAlive` in source modes with out
  or removed roles.
- `player.isDamaged / isHealthy`: source HP comparison with no nohp mode;
  no additional alive/dead guard. In particular this is not the native
  rule `injured` Guard, which adds an alive restriction.
- `player.getHp / getDamagedHp`: default HP is clamped at zero;
  explicit raw is actual signed HP, and damaged HP is max minus the
  corresponding raw/clamped HP. Unknown/noninteger or concealed vitals
  held, not converted to zero.
- `player.isLinked`: logical linked state only, after source logical-link
  mapping established; original getter chooses linked2 vs linked class
  by layout, explicitly tested both source presentation branches.
- `player.hasSkill / hasStockSkill / getSkills` remain HOLD: exact source
  getSkills includes equipment/additional/temp/hidden/invisible/forbidden/
  filtered lists, then expandSkills. Native local names/booleans and
  loadout are not a verified canonical source skill identity/expansion.
- `player.hasMark / countMark / getStorage` remain HOLD: actual source
  countMark reads arbitrary storage; a number is its value, an array
  its length; native ruleMarks is owner/id set, not source storage.
  Unknown mark must not become false/zero.
- `isOut / isRest / isDying / isTurnedOver` not admitted here: source
  lifecycle/active dying membership or positive turnover not established.
  No hidden/private source state is fabricated.

Test executes selected actual source methods from the independently pinned
GPL blobs `player.js` 4351b4824b6c4b7128d1009d9c981271734c78fe and
`get/is.js` f0f0acf4727ad6d39f80b43f2843c762437ace25 over minimal
DOM-shaped fixtures; it does not bootstrap the upstream game or assert
identical gameplay. Actual target native complete identity matches and
decision/terminal snapshots are compared, with cold restores and stale
capability, hidden-state scope and invalid-input holds. Fixture-only source
out/removed/nohp/raw-negative and storage/group-expansion negatives are
explicitly separate from actual target positive cases. No music, images or
recordings accessed. Compare only exact supported API/context shapes,
not all occurrences of these methods in upstream skills.

Run: `node --expose-internals tools/noname-native/role-read-query-probe.mjs SOURCE_BARE_REPO NATIVE_CODE_CHECKOUT`.
