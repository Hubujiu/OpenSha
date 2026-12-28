# Optional once per global turn: bounded authoring helper

OpenSha already has closed Program.ask, mark and unmarked; it never needs custom JS counter code. This helper compiles exactly one static owner-specific usage per natural global turn, recorded before the accepted effect; refusal is skip. The pack decoder checks the exact same rule marker ID. The existing Lean Language guard and Arena mark operation remain unchanged.

Noname fixed source commit 8bacf20aa4be118c50b573678a53b12bf7e34280:
- `library/index.js` blob 7f87dd7b19c2ab8d5e029d61e127353fdd0b81d5, filterTrigger: numeric usable compares the current player's triggerSkill count.
- `library/element/content.ts` blob b8bbd780a0085f8d6a9ae54787bf9583e8633bc0, createTrigger: if optional choice refuses it returns; only accepted invocation increments triggerSkill before actual content. The phase event first publishes phaseBefore, THEN creates a fresh stat/triggerSkill record for every alive/dead player. `Player.getStat` (blob 4351b4824b6c4b7128d1009d9c981271734c78fe) reads the last record.
- Native `engine/game.ts` begin resets ruleMarks when a turn starts; `engine/ruleset/core.ts` keys guards per owner; `engine/triggers.ts` rechecks at entry, answers the actual pending choice and marks before the accepted effect.

The source and native turn boundaries are **not generally interchangeable**. In particular source phaseBefore still sees the previous stat until the original reset; this source window and ambiguous cross-boundary effects are held. Also hold explicit source usage restoration/reset, usable>1/dynamic usable, AI/automatic frequent choice, forced/dead/out/online, active invocation, round/lifetime counters, nested/reentrant unusual source timing, and extra/ skipped-turn source equivalence until separately proved.

The test uses a portable native synthetic table and the actual immutable match submit/restore, not a fabricated scheduler. Three sibling signals each turn produce independent owner counts; owner 1 declines then accepts, owner 2 accepts first, owner 0 declines throughout. No hero admitted and no source-runtime claim from this native test.
