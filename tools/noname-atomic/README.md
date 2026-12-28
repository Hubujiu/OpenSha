# Native atomic write mapping, experiment 1
Pinned original libnoname/noname 8bacf20 and actual current native OpenSha b4d4f4d. This is a closed authoring adapter only, never a transport API or arbitrary direct Effect injection. Input opensha/noname-atomic-operation/1 accepts only literal positive integer draw/loseHp and a trusted rule's owner/target binding. Shape recognition does not establish source context. The actual installed rule is independently decoded by native readPack/readTable; runtime accepts only legal revision/actor/physical actions.

Native capability inventory:
- engine/ruleset/language.ts blob6abaa387fd0165ca3b9da82bc3243e868d62bde3, corresponding formal Ruleset/Language: closed operations draw, heal, damage, loseHp, loseMaxHp, extraTurn, takeJudgement, mark, announce, signal. Native guard types: takesPart/isActor/isTarget/isTurn/living/injured/linked/faceDown/hpAtMost/handAtLeast/equipped/hasSkill/isCard/family/turnIs/amountAtLeast/unmarked/marked/plainTurn. Bounded program act/seq/branch/ask/skip, query edit set/add/floor/ceiling/fix. 
- engine/ruleset/core.ts blob5b0d1ea01acf5c4175570d26542ff59b555daf2f snapshots HP, cap, count, general, equipment, skills, flags, turn, stock, processing, marks; typed agenda/guards/queries, no arbitrary state-field mutation. 
- engine/triggers.ts internal BusFrame open/close/enter/return/eval/answer/output, source of effect owner/target resolved inside admitted rule. engine/index.ts blob1daaf1efa8e25374b1e7c6401269d4598551cde9 public boundary validated actions only.
- engine/model.ts blobbc36ea980ab3d0f6844439dad6758d4c8d9fabbe: choose/activate/play/recast/end/discard/respond/pass actions carry at revision, actor, relevant material. No direct arbitrary program injection.
- formal/OpenSha/Kernel.lean blob061c995b0df2bcbab295494299fb94ee68f30c86 native command revision/seat, inventory/piles/selection/closing checks. Native language has proof/checked scope; this fixture does not add Lean proof or establish Noname rule equivalence.

Source mappings:
- draw literal count: exact source Player.draw schedules typed draw event with contextual source owner in fixture; source actual card movement not executed here, prior #169 actual native source-IR lowering narrow only, held for source physical receipt + trigger/provenance. No bottom/special pile/event modifiers.
- loseHp literal count: exact source Player.loseHp + actual loseHp/ changeHp source content executed with synthetic boundary objects. Ordinary hp decrement, shield unaffected and changeHp event history bounded observation; dying body held. Native actual portable gameplay compares lowered with independently authored same program, real validated card payments/restore/terminal. Does not prove native/source whole gameplay equality or JS scheduler ordering.
- recover/damage: contextual source/card/card materials/source count/nature and trigger windows not generally mapped; native damage source fixed rule owner. hold.
- loseMaxHp/extraTurn/takeJudgement/announce/signal: native operations exist, exact source semantics not yet compared. hold.
- mark: native idempotent numeric key (owner,rule id). Noname named count add/remove/expiry differs. hold.
- discard/gain/lose: need private physical-card ownership and native reason/trigger/cost; native scoped menu/typed physical cost evidence exists independently, not general direct write.
- all reads covered by independent read query agent, not this task.

No source game/media imports or full App execution; source slices verified blob and commit/tree. Node CI real source method proposal and HP content against synthetic boundaries, native portable match actual legal commands plus full state/restore/negative controls. Source full runtime and production eligibility false.
