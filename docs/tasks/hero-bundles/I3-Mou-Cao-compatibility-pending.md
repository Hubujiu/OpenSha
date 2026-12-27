# I3 candidate: exact #67 Mou Cao Cao compatibility — validation pending

Source base: 803e829eca6afa61c1c884edd52223120c4918b4 (35-version tested bf10c65 code plus documentation receipt). Producer #67 exact manifest at 256b495a24452823b34425c40dd9498a6971a438, source I30 a869c8c4a4686a2a5f13f607f5e65cc2cb94a317. Patch H4B-mou-cao-a869c8c.patch SHA256 aa5a2d877e2a1b558e0c0a25cd87701f0cdbdd20b9226bb3f1225de0d5ae5567, blob 96b815b814263a511bb26b3716eae3d72b0b104e. Version msgs-4647-classic revision 37645, sk-4644/4645/4646. Producer's own reported 4 matches/873 moves are not this tree's replay receipt.

Actual Git three-way application of producer patch into target in isolated Dot checkout reported 8 conflict paths (pilot-contract, cards, effects, generated, kernel, model, formal Roster, hero-pilot test; remaining paths applied). The cloud transport repeatedly failed before saving. This candidate reconstructs from exact fixed target Git text and the original patch: exact matching hunks (or uniquely anchored changed spans), followed by explicit resolution of five remaining mismatched/ambiguous spans:
- append producer native skills preserving exact Qingjian skills;
- preserve original generated array bytes/35 entries and append exact new record in Lean roster order (regeneration must verify equality);
- add independent game fields while retaining Qingjian fields;
- append exact Lean roster record without deleting previous entries;
- increment registry count assertion 35 to 36.
The unchanged producer-independent rules, checks, policy, directed tests and replay driver are carried from the original patch. Existing game/card/effect/kernel/model additions are retained; the new replay driver is registered in the existing full verify sequence. No changes to user UI layout, shared I, media or other test scopes.
 
Do not call this candidate proved or officially integrated. No new target NSH, build, generated equality or Lean execution has completed at this checkpoint; cloud terminal checking itself hung. Confirm generated output, all previous 35 and new exact-version directed tests, replay both positive and negative branches (4 real games minimum), restore/privacy/voice metadata, and full code/proof. New proof frame fields can change raw prior replay digests; compare old behavior rather than assert historical byte identity without rerun. Separate acceptance for authorized portraits/voice, real playback and an independent reviewer remains outstanding.

Commands: `nsh test tests/h4b-mou-cao.test.ts`; `node tools/ci.mjs code proof`; driver runs as part of verify, and is individually reproducible with `node tools/verify-h4b-mou-cao.mjs` after Lean build. Preserve actual fixed candidate output and failures; no self-signoff, no formal acceptance, no merge/deploy.
