# Local GPL-3.0-only experiment: compatible-operation boundary
Source libnoname/noname 8bacf20aa4be118c50b573678a53b12bf7e34280. Target historical OpenSha 0e4568f17958e603f9d4dda75afa1f97fb6c429a, tree f88fb1c3546b8a14e4b0a670fa5ff60f1cbcda3c. No upstream executable code, assets or audio imported; no publishing.

| Source operation | Native authority / existing host primitive | Gate |
|---|---|---|
| own phaseJieshuBegin, useCard | ruleset/core signal and triggers dispatch after actual paid use or start of own end phase | validated for the two exact sources only |
| get.type(event.card)==trick | effective face family 锦囊, not 延时 | actual ordinary and delayed control |
| player.draw(1) | native bus draw owner, zones receive/takeTop with physical ownership, invariant check | validated ordinary stocked deck draws, identity offline; extra source-sensitive/global deck modifiers held |
| frequent optional activation/chooseBool | actor-bound pick, native BusFrame yes/no, token revision; replay actions only | explicit human choice proven; AI/autofrequent policy held |
| event creation, await, child result | existing native BusFrame eval/answer/return/output suspend/resume | only typed built-in continuation, no arbitrary callback or new generic source scheduler |
| countCards(h/e/he), isIn | scoped zone counts, alive state | feasible typed pure reads; no generic lower yet; own vs observed hand data/removed/out and other modes differ |
| chooseToDiscard / discard | native legal menu and physical zone move exist; must bind payer, filter, optional cancel and exact discard reason | contextual discard/permission, private costs and result binding held; no yes/no stand-in |
| damage() | native damage requires explicit cause, legal actor/target, source, count, nature | source defaults inherit customSource/event.player, base/extra damage and card/cards; hold without exact context |
| addExpose | identity AI.shown transition conditional on role/reveal and cap | no exact state correspondence, hold |
| trigger.num++ / !event.numFixed | native draw-count modifier and marks, but source fixed count and mutation timing need proof | hold |
| event.finish / result.bool | typed local continuation and choice result can model bounded branch | only when represented by proven actual context; not arbitrary event cancellation |
| addMark / countMark | native rule mark ownership exists but source repeat count, skill name and log semantics need typed counter | hold |
| viewAs, mod, subSkill/groups, dynamic AI, event.set | distinct rule context and identity dependencies | unsupported, fail closed before effects |

Source evidence: standard skill.js blob 13991a191bdad451b68f453cc519349cca335236 lines1548–1564,2310–2317; get/index.js blob2aa678d3… lines3359–3385 (type vs type2); noname/library/element/player.js blob4351b482… lines6075+,7894–7953,8929+,9560+,13313+ (discard/draw/damage/expose/isIn); content.ts blobb8bbd780… lines4105+,5151+,10851+ (frequent activation / phase end / deck draws). Source AI, animation, Guozhan pre-hidden, and generic event-order equivalence not demonstrated.

Receipts: lowering-receipt.json records canonical IR/source digests, actual target rulepack byte equality and 14 rejects. differential-receipt.json records actual matched history and branch results (two real native modules, not execution of upstream JS). No additional new Lean proof; identical target generated rules inherit historical engine proof evidence only to its original scope. Production eligible=false.
