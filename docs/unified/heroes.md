# Unified hero catalog and migration status

The 79 historically installed versions now have one immutable content catalog in
`content/hero-catalog.ts`. It owns the complete general profiles, 133 initial
skill bindings, pinned profile revisions where the prior implementation had a
revision, legacy scenario identifiers, required rule packs, and current
composition constraints. `engine/hero-admission.ts` validates this data with a
generic algorithm and independently checks the profiles against the generated
Lean roster. The canonical catalog intentionally preserves every existing
runtime skill key and profile field.

The [review table](../roster.md) supplies the only playable subset.
`unifiedIdentity()` builds new five-seat games using those exact versions.
An explicit order must be a permutation of the full reviewed list.
`installedIdentity()`, `heroIdentity()` and `heroPoolIdentity()` retain the
older layouts for historical verification.
All constructors, including the original stock and pilot adapters, delegate
to the [shared builder and exact decoder](identity-layouts.md). The host
reconstructs a private immutable layout for an equivalent external copy.
The Lean opening model replays the draft and the initial shuffle from the seed.

## Compiling the roster

`node tools/compile-roster.mjs --check` reconstructs the program IDs and
schema of each skill directly from the installed programs and versioned
profiles. The linker validates complete ownership, duplicate IDs, cross-owner
references and the exact compiled content of v2 rules also shipped in a
version-specific pack. It preserves two query rules for a single slot and
a v2 rule group followed by a v3 listener. The equipment action has its own
namespace. Missing programs fail the build.

The same invocation reconstructs `formal/OpenSha/RosterData.lean`. The
historical ordering of version IDs in `content/identity-order.ts` is separate
from the default draft order. A new version follows that prefix. An omitted
or duplicated historical ID fails. Use `--write` after intentionally changing
content, then build Lean, regenerate the runtime tables and review the
inventory, catalog and replay checks.

## Executable skill coverage

`content/hero-skill-bindings.ts` reports execution coverage per exact version and
initial skill. A catalog row is not executable DSL. A whole hero is counted as
DSL-complete only when every initial skill has a complete DSL implementation.

| Scope | Count |
| --- | ---: |
| Existing versions in the unified content catalog | 79 |
| Initial hero-to-skill bindings | 133 |
| Skills executed fully through the DSL | 133 |
| Skills requiring both DSL and native code | 0 |
| Remaining native skills | 0 |
| Heroes with all initial skills completely in DSL | 79 |

The first ten DSL bindings are the seven classic base skills 咆哮、闭月、集智、连营、枭姬、英姿、马术
and the individual 马术 bindings of 谋马超、马岱、SP庞德. The base seven have v2 content
sources; the other three retain their existing v1 modifier packs. Coverage is
counted per initial version-to-skill binding. Other acquired or training-mode
implementations do not increase this count.

The v3 query book adds 16 bindings through 17 clauses. 武圣、龙胆、奇袭、国色、急救
and both printed versions of 倾国 select physical materials. 空城、谦逊、奇才
supply target and range rules. 无双 controls response counts and 救援 supplies
a recovery bonus. 护驾、激将 select responders by demand, authority and
faction. 克己 queries attack history at the discard boundary. The full initial sets of 张飞、关羽、赵云、甘宁、陆逊、黄月英、吕布、刘备、吕蒙
now use compiled rules. A pure query cannot mutate the stack, inspect another
seat's hand, or itself pay a cost.

The v3 action book adds seven active skills. 苦肉、制衡、仁德、反间、青囊、结姻、离间
share selection, payment and instruction evaluation. 木牛流马 uses the same
engine as an equipment action. It does not count toward hero coverage.
黄盖、孙权、周瑜、华佗、孙尚香、貂蝉 now have complete initial skill sets in DSL.

The event book implements judgment, preparation, draw replacement, incoming
target and post-damage programs for 洛神、观星、突袭、裸衣、刚烈、反馈、遗计、奸雄、
天妒、铁骑、流离. 鬼才 uses a physical-zone replacement query. All 25 standard
versions have complete declared initial skill sets. Their extended namesakes
remain independently tracked by exact skill version.

张飞 is the first fully migrated initial skill set: 咆哮 is rule 9, bound to the
public skill subscription and the actor's shared Slash face. Its unlimited-use
grant is the generic boolean query `@unlimitedUse`; the quota combines it with
explicit numeric constraints using a real `null` unbounded case. The native
`has("咆哮")` unlimited branches have been removed from both runtime legality and
the independent command referee. Dynamic acquisition, withholding, concealment
and silence are re-evaluated through the public skill set. Explicit setters,
ceilings and fixed caps still constrain the grant, and paying an equipment
source removes that source before evaluating the proposed use.

Additional event programs cover 曹仁 and 界郭嘉 completely and the injury
skill of 界荀彧. The declared branches retain their printed skill origins.
The independent replay checks closing draw supply and orientation. Each
optional hand delivery rechecks the actual giver, recipient and card. Hand
thresholds run after nested draw windows have settled.

The payment and comparison book covers 强袭、驱虎、扞难、势吓. This
completes 界典韦 and 界荀彧. Each menu is reconstructed from seat order and current zones. Six
in-range changes to accepted choice indices must fail independent replay.

The recorded event choices for 杨阜、牵招、郝昭 use physical loss, damage
and end-of-turn evidence. These complete all three profiles. The installed
program defines who selects, what they can select, and the operations applied
to the result. The replay checks actual cards, seats and delayed orders.

Five intercept programs complete 曹休、马岱、界马岱. They distinguish static
and lost-HP distance credits, private weapon-range prices, judgement
replacement and turn-scoped restrictions based on the final payment.
马岱 retains the existing v1 riding rule. The other version uses its own
distance clause and does not receive that old modifier.

The damage response book supplies the ordered actions and conditional
follow-up for 谋夏侯惇’s 刚烈. The resolver assigns a unique ticket to
each actual debit. Nested reactions settle before their parents. Private
menus distinguish the owner's physical cards from the opaque choice of
another hand. The replay checks the sampled card and the price transfer
before following its colour guard.

The pile search book implements 势娄圭’s 灌沙 and 急御. Every successful
search removes one material without changing the order of the remainder.
The first use records an obligation for the gained cards. Only actual use
of all of those materials enables a second payment. The three transcripts
include a refusal, a same-turn limit increase and an actual repeat.

The delay book implements 韩浩史涣’s 慎断 and 勇略. Tickets identify the
discard event, physical hand card and owner. An exit from the discard pile
invalidates that event. The target declaration survives cancellation. A
separate program clears an in-range delayed trick and opens a virtual
attack. The return checks damage and exact delivery, including lethal
rescue interruptions. Seed 10283 reaches such an ending at revision 166.

The judgment book implements 陈群’s 定品 and 法恩. A paid judgment retains
the actual payment, eligible wounded seat, original reveal and any retrial
through the final effective suit. Turn history records uses and discards,
excluding recasts and death settlements. A separate listener observes
flips in either direction and links being applied. Its optional grant goes
to the event subject, with a separate response per observer. Five complete
games cover 126 prompts, 226 in-range substitutions and 40 mutation classes.

The printed suit programs implement 孙资刘放’s 瑰藻 and 讥谀. The first
filters the actual discard-phase payments, then offers benefits in order.
The second separates the actor’s target choice from the payer’s private hand.
The turn keeps suit prohibitions and selected seats. Only a playable hand
card can extend the limit. Three full games exercise 37 menus, 102 distinct
alternative replies and 30 additional mutations at pinned revisions.

The claim book implements 谋曹操’s 奸雄, 清正 and 护驾. Each actual
damage debit can issue one ticket per owner and position. The optional
draw is recorded even when the deck is empty. A shared bounded meter
prices full suits, and delegation preserves the original source. Four
games reject 162 in-range alternatives and 19 further mutations.

The phase cost book implements 谋夏侯渊’s 神速 and 整辎. It binds each
selection to its ordered prices and each attack to its face, target
and response policy. The end-of-turn check counts actual damage by
source. Four matches reject all 375 in-range alternatives and thirteen
additional mutations.

The collection book implements 谋甄姬’s 洛神 and 曹纯’s 缮甲. It records
the original start seat even when two rotations leave the same queue.
Hand-limit exemptions end at the first departure. Equipment departures
reduce the next physical price, and an empty payment can qualify for
both rewards. The attack receipt identifies the exact target. Eight
matches reject 376 in-range alternatives and eight additional mutations.

The sequence book implements 陈情 and 默识 for SP 蔡文姬. A rescue grant
reserves the round before any on-gain prompt and pays from the helper’s
current eligible cards. Repeated declarations use a bounded list of
public names, new hand materials and fresh targets. Three matches exercise
34 prompts, 133 alternative menu indices and 19 receipt mutations.

The decision book implements 怃戎 and 矢志 for 界张嶷. It provides private
row and column choices, damage attribution, one anonymous hand source,
physical payments, draw deferral and a compulsory printed-face change.
All 323 alternative menu choices in the six replay fixtures are rejected
under the original continuation. The reviewed skill kinds also govern
temporary suppression, including 借兵 in seed 10394.

The strike book implements 铁骑 and 烈弓 for 谋马超 and 谋黄忠. The per-target
decision is sealed until both replies arrive. A different clause freezes
the material suits for the current use and compares the revealed cards
against that record.

Three programs in `content/skill-staged.ts` complete 羊祜 and 界吴懿.
A retained physical card opens a private comparison on the next play phase.
The cap applies to comparison only. The subsequent search uses the printed
rank. A different program orders equipment uses and resumes after nested
windows. A third spends a selected set, reduces distance and binds additional
targets and a possible draw reward to the first eligible use. An armed
primary and its victim form a single choice. The suites replay 2,261 moves
in eight matches and reject all 1,023 other in-range ballot indices under
the same prefix and settlement in both TypeScript and Lean.

Four programs in `content/skill-progress.ts` complete SP孙尚香 and 赵统赵广.
The former records actual draws by a healed player, tests that a beneficiary
remains wounded and alive, changes maximum health once and grants a skill
on equipment loss. The latter uses tagged physical payments. A single
effective face survives the use and committed actions count toward the
next preparation phase. Seed 10328 now ends on move 254. Temporary
suppression prevents using the final Slash as a Peach. The differential
checks both the suppressed and unsuppressed rescue.

Six programs in `content/skill-reserves.ts` complete 程昱、杜畿、蒯越蒯良.
The admission test changes a valid parameter in each program and requires
rejection of the altered official source. Across six seeded games, the replay
test replaces every choice with every other row of its original menu and
checks the rejection reason in both engines. It separately changes two sealed
records, a conversion mode and a retained gift.

Five programs in `content/skill-reactions.ts` and the judgement claim in
`content/skill-events.ts` complete 毛玠、戏志才、杨修. Counterspells and rescue
cards count when actually used during the owner's play phase. The relation
is private state tied to the owner. Linked draw counts, target cancellation,
discard permissions and a declared family each have separate contracts.

Seven programs in `content/skill-gifts.ts` complete 糜竺、马忠、邓芝、谋郭攸之.
They share exact payment, private card selection, distinct face comparison,
deal and hand allowances, first-departure credit and return of an eligible
discard. Private prompts bind paid prefixes to the previous frame. The
independent checker accounts for treasure cargo before its equipment and
follows the schedule across commands that complete several turns.

The six printed programs in `content/skill-fields.ts` cover 曹真、李通、钟会、毌丘俭.
The attachment zone has a declared visibility, trigger, release and optional
hand limit modifier. Preparation thresholds carry their own cost, reward and
derived action. The two derived keys bind to the exact spent source and keep
their separate dispatch evidence. They do not add printed skills to the pool.
The private target-use counter retains its historical save key.

Six programs in `content/skill-offers.ts` complete SP庞德、乐进、满宠、SP曹仁.
The interpreter reconstructs price and response menus from each participant's
current cards. The first matching clause runs after payment reactions. The
health price can suspend until the matching resume frame. An end-phase draw
records a separate transfer interval for each recipient. SP庞德 also retains
the registered 马术 modifier. The old choice indices and voice origins remain
part of the replay and presentation contracts.

Six programs in `content/skill-sets.ts` complete 王濬、裴秀、司马朗.
The selector computes the full card price before choosing seats. Its
clockwise execution order is independent of the selection order. The
closing exchange distinguishes the acting seat from the owner and checks
each private repayment. The rank relation uses a single physical card
and the previous committed use. A rankless use breaks the chain.

The three transfer programs implement 慷忾 and both 忠勇 versions.
曹昂 uses a paid private gift with an optional equipment use by its recipient.
周仓 consumes the last real response on the table and may follow with a
paid attack. 界周仓 tracks all targets and material receipts in a nested
use before allocating cards, bans and bonuses. The three versions have
separate owner bindings and verified continuation menus.

The history book implements 进讨、精策、奔袭 for 吴班、郭淮、吴懿.
It separates shared-use ordinals, deduplicated public sequence numbers and
turn-wide uses. The four range and quota modifiers in
`content/wu-skill-library.ts` and the committed-use program in
`content/skill-history.ts` all belong to the same 进讨 binding. Dropping either
source fails catalog admission. Benxi counts include judgment-phase counters.
The two command validators independently check the complete turn tally.

The final two bindings use damage-response programs and a compulsory-discard
subscription. The return offer identifies its owner, the initial debt and
the batch revision. A grant spends one recipient credit per round and restores
the same physical card before drawing. Declines leave the credit available.
Other discard causes in later reference text lie beyond this archived rule.

The AST inventory tracks host calls and state writes separately from the
compiled bindings. Each reported general-page revision applies to the
profile. Skill references have their own evidence in the material catalog.

## Composition and saves

Run `node tools/verify-pool.mjs` for 395 complete games covering 3,081 pairs,
78,526 submitted moves, 355,591 legal-command checks and 44 cold restores.
Pairwise coverage leaves other five-seat combinations untested.
The independent `--proof` regression suite checks 34 complete games and 8,831 moves.
At revision 80 of seed 324, the closing phase suspended for 忠纯 after
明伐 lost a comparison. The restriction now lasts through the return,
immediate-use and new declaration windows, then expires at the actual
turn boundary. TS and Lean reject flipped restriction bits at each
revision from 79 through 83. At revision 213 of seed 4413, 去疾 heals another
seat before the payer loses the last point of health. Both checkers reject a
missing heal and a change from health loss to damage across the turn boundary.
The additional `--matrix-proof` suite sends all 395 games to Lean and includes
48 negative controls for changed skill loadouts, equipment payments, selection
order, authority, nested uses and payments under suppression.
Seed 10025 now resolves a fourth suit inside a counter chain. Seed 10183
records a third suit during a rescue before releasing the earlier use. CI runs
all three suites. Each game compares the reconstructed public rule view to
the runtime snapshot at every decision and at completion.

### Legacy layouts

The new factory preserves the exact legacy scene contents and IDs. The legacy
25-profile random pool also remains unchanged. 王濬、裴秀、界张嶷、羊祜、界吴懿、界周仓
retain their prior 4–8 seat factory layouts; the other 48 qualified versions
retain the five-seat limit. The product default remains five seats. A templated
legacy scenario ID preserves the seat count during construction and restoration.

There is one additional, explicitly bounded legacy composition contract in
`content/hero-compositions.ts`. Calling
`heroPoolIdentity("guohuai-caoren-five-v1")` creates a five-seat identity scene
whose fixed candidate pool is the original 25 versions plus 郭淮 and 曹仁. It has
its own stable scene ID and is recognized by the ordinary save loader. The
admission check requires the complete canonical roster in its declared order,
five seats, and the stock rule pack. Replacing, removing, reordering or appending
profiles does not produce another admitted combination. This factory is a
programmatic entry point; it does not change the product's default random pool.

| Qualified participant | Reviewed state boundary |
| --- | --- |
| 郭淮 / 精策 | Current-turn owner checked on use; usage flags have the complete skill key as their prefix and expire with the turn/play phase |
| 曹仁 / 据守 | Actor-indexed continuations; draw and face-down status apply to that actor; the existing kernel checks the status ledger |

These programs have separate IDs and actor-indexed state. The preserved
composition fixture exercises the same two DSL skills as the full pool. The runtime draft requires
three candidates per seat; a pool containing only the five eventual players
does not satisfy that existing kernel contract. The verification selects both
qualified participants through their real shuffled draft choices from the
27-candidate pool.

Every installed initial skill now has a compiled binding. The complete pool
requires all 79 versions and uses only admitted profiles. A different custom
composition still needs its own registration. Pair coverage exercises the
actual single-owner windows in these games and leaves higher-order interactions
as a separate verification question.

## Base-rule revision and old saves

Adding the executable 咆哮 rule changes the base program identity, including for
games whose selected participants do not include 张飞. A new-save cold restore
does not establish old-save compatibility. `engine/legacy-stock-save.ts`
therefore pins the historical eight-rule stock pack and accepts one explicit
destination: those exact eight rules plus the exact new rule 9. A later rule
change cannot inherit this migration exception automatically.

The upgrade is limited to v2/v3 saves with an exact old stock signature, no
custom `rulePack`, and an unchanged known identity scenario. Ordinary 4–8 seat
layouts, the eight-seat double-spy layout and the qualified legacy identity
scenes without an additional pack are recognized. The entire scenario structure
is compared against its canonical factory. The new composition scene, unknown
scene IDs, custom packs and legacy scenes with an additional required pack are
outside this stock migration. They retain the normal rule-identity check.

Accepted saves replay every original command through current legality and
kernel checks. Neither action values nor draft choices are repaired. Compact
v3 rows must remain canonical, and upgraded v2 action objects must match their
canonical reconstruction. Any incompatible historical move still rejects the
save. Synchronous and asynchronous restoration use this same path.

The fixtures in `tools/fixtures/unified/` were produced using an isolated
checkout of baseline `ab1611c3ee12f29cc093ddf16306abdce7dc0f68`. The real stock
game contains 11 moves and has already used two Slashes with 张飞. The regression
compares its public view, private card ledger, random state, complete turn
state, original commands, and the result of continuing with a third Slash.
The only expected public-view change is the additional `rule#9` ability-title
entry. Re-encoding writes the new rule identity, so an upgraded old save is not
byte-identical to the original file. A subsequent current-version cold restore
is byte-stable. Modified signatures, old rule bodies/IDs, scenario fields,
skill lists, custom packs and invalid/noncanonical commands are negative cases.

## Repeatable validation

Run:

```sh
node tools/verify-unified-heroes.mjs
# After inspecting an intentional source or coverage change:
node tools/verify-unified-heroes.mjs --write
```

The command checks all 79 profiles against the generated specification, verifies
54 legacy scenario adapters against the unified factory, starts a five-seat
product game for every version, cold-restores its opening, runs the regular
public-view AI to a terminal result, and cold-restores the terminal save. It
also rejects altered profiles, skill lists, version keys, portable code claims,
revisions, scenario IDs, duplicates, unsupported mixed scenarios, and missing or
foreign rule packs.

The compatibility matrix additionally checks all 30 previously supported
4–8 seat openings for the six qualified versions, restores their saves, and
checks that the other qualified versions still reject unsupported seat counts.
The original `node tools/verify-hero-pilot.mjs` also continues to validate 王濬's
seven-seat fatal self-release case against Lean.

The composition regression runs 12 complete games with both 郭淮 and 曹仁 selected
through ordinary draft commands. It checks the draw recipient and amount,
the flip recipient, unrelated seats' status, and turn-flag ownership. It restores
the first actual skill decision for each participating owner, submits the same
action again, and compares the complete resulting runtime state. Both skills
execute from all five seats across the fixtures.

The saved result is `docs/unified/hero-validation.json`. Its source digest covers
the engine, content, standard factories, session bridge and verification script;
the default command compares the current digest, summary and detailed rows
against that committed report. Only the recorded Node patch version is ignored.
`--write` refreshes the report and runs the same comparison. Rerun it after
relevant code changes and review the resulting diff.

The recorded runtime fixtures contain 79 unified-pool complete games, 17,577 submitted
moves, 158 cold restores, 30 additional layout opening restores, and
719 negative controls. The separate composition fixtures contain 12 complete
games, 2,430 moves, 70 cold restores, 23 精策 executions and 46 据守 executions.
The source and coverage digest is refreshed after the base-rule migration.
These are finite runtime regression results. They do not establish universal
skill correctness, arbitrary composition, or a complete runtime refinement proof.

## Trial admission from reviewed materials

The [admission guide](identity-admission.md) covers the five CLI modes, the
per-skill receipt format and exact reconstruction of the exported project.
Use `--screen` for eligibility and evidence gaps. Use `--admit --output PATH`
for a standalone NSH app and `--verify PATH` to rebuild the same selection
independently. Pass `--installed` to keep all 79 installed versions without
adding the four reviewed editions. The original 79 remain the default roster
in this checkout.

Run `node tools/identity-intake/index.mjs --check` to rebuild the eligible
groups. The default includes every reviewed complete group. To test an explicit
selection, export one canonical file per group and pass repeated `--input`
options. For example, from the checkout root run

```sh
node tools/skill-materials/programs.mjs --emit msgs-1058-classic > candidate.json
node tools/identity-intake/index.mjs --trial --input candidate.json --output trial-results
```

Use a new output directory. Omit `--output` for an ephemeral verification.
The compiler reconstructs each reviewed record independently, including its
exact owner, mode, revisions, skill order, evidence, prices and program data.
It rejects single skills, duplicate groups, partial owners and changed records
even if their supplied digests agree. Existing groups must reproduce their
installed executables. A missing or ambiguous rule stops admission.

The trial builds an isolated copy of the same content, engine and Lean sources
with just the generated additions. It builds the Lean books and TypeScript
export, recompiles the complete catalog and requires a byte-for-byte second
compilation. A fresh process admits the catalog, checks the actual draft,
plays five-seat games, checks every offered command and restores cold saves.
Lean replays each completed game and checks altered commands at named
revisions. The trial directory contains the generated sources, compiled
catalog, receipts, traces and verification report. It cannot authorize
a profile in the running game.

The checked examples include a v2 rule, a v3 action and the uninstalled
classic 典韦, plus the reviewed 界司马懿 event and query. The latter
uses the same engine to replace a judgment with a hand card and an
equipped card. It has separate replies for both points of one damage
packet. The trial checks the actual printed version and source on each
notice, then rejects altered retrial identifiers, costs and captions.
The combined trial seats both editions of 典韦 together,
pays both prices, tests the per-phase quota against the per-target quota,
and swaps the two skill keys in negative controls. The base game continues
to use its original 79 profiles. Admission here is evidence for the exact
reviewed build and the exercised traces only. It does not establish that
the rules on unreviewed pages have been interpreted correctly.
