# Atomic discard batch and finite return budget

This is a shared supply primitive for future single-discard reactions (including 谋夏侯惇·清俭). It does not change the live resolver, UI, card deck, identity modes or original EndPlay theorem. It is not a claim that compulsory-phase Qingjian is currently playable.

## Input boundary

The host issues the compulsory closing group with the real actor, round, turn, action revision, physical hand and stable hand limit; eligible return owners come from the persisted, round-scoped owner/recipient ledger. Every selected card is a physical hand-to-discard transfer, with ordered hand removal and its current discard-pile receipt. The host must keep the ledger and closing state in the same revisioned transaction; rebuilding a fresh ledger mid-round is not permitted. A group initially owing two or more cards remains one batch across its UI countdown. Its final one-card click is never a new single-card-discard entitlement.

Single-discard receipts require reason discard, one unique physical card, exact actor/round/turn/anchor and that card in the discard pile. Use, recast, equipment replacement, death clearing and multi-card batches are not accepted as single discard. The pending confirmation seals owner/recipient, batch anchor, card and revision. Acceptance requires exact return discard->recipient hand and a verified owner draw (or host-confirmed depletion). A self-return plus self-draw can add at most two excess cards, and consumes that owner/recipient/round token. Declining preserves the token but closes that exact group; it cannot reopen. A different recipient in the same round or the next round has separately scoped authorization.

## Progress measure

Let k be current excess, u the unused exact entitlements for this recipient, and p = 1 while one sealed return confirmation is pending, otherwise 0.

- Closed group: measure = 0.
- No remaining entitlement (the legacy case): measure = k, exactly the original mandatory countdown.
- Otherwise: measure = 2k + 4u + p.

Ordinary discard decreases k by one. Opening a single-card return spends one discard decision and adds at most p=1, so measure decreases. Decline closes the batch without spending the round token. Accepting increases k by at most two, but consumes one u and removes the pending p, strictly decreasing measure even in the worst self-return-plus-draw case. If no unused token remains, the measure returns to the exact old excess. The Lean abstraction proves strict descent for every legal step, path length plus remaining bounded by the opening budget, closed state has no transition, zero-budget exactness, and exact per-round pair consumption/preservation/reinitialization.

The TS reducer validates the physical receipt, snapshot/revision, complete batch and entitlement; it also checks strict descent at every accepted transition. The Lean proof models those accepted transition shapes; it is not yet a machine-checked equivalence proof of TS and the live resolver.

## Integration plan (not done)

To enable actual forced-phase Qingjian, the kernel must project authoritative batch/eligible-owner/used-round/pending-receipt state, require the exact physical return and draw witnesses, and extend Closing/EndPlay with this measure only when the valid additional context exists. The old ClosingAt/remaining/countdown/end-play-bound statements should keep their original behavior for all zero-entitlement frames. A new optional prompt is authorized only as a sealed response to a completed single-card batch, not an arbitrary reopening of play. Do not add an unrestricted discard recovery path. All nested simultaneous/other-role discards and dynamic hand-limit changes need their own verified batch/settlement contract.

## Evidence

Linux Dot (not personal Codex), NSH 0.9.0 24aaed6, Lean 4.19.0, TypeScript 7.0.2. Native nine targeted tests include exhaustive bounded progression, stale, wrong seat/round/card/anchor, multi-card split, use/recast/death, duplicate receipt and same-round reused token rejection. Full code gate 602/602. Lean standalone strict/bounded/round-ledger proof passes. Real standard identity seeds 0–7 completed 1,764 moves, all eight full traces accepted by Lean and terminal save/restore byte-equal; 59 compulsory discard groups (36 single, 23 multi), 99 actual physical discard commands. Independent zero-budget reducer matched each real countdown; the real game state was never modified by the new reducer. 35 actual single-discard snapshots also fed into *shadow* self-return plus draw contract checks; 93 wrong-card, repeated-token, and false-last-click negatives rejected. These shadow checks are not Qingjian gameplay/voice/UI evidence. The same eight-game receipts (summary hashes only) are in discard-budget-evidence.json. Abstract exploration covered 28 roots, 311 accepted transitions and 133 terminal paths, independent of real engine gameplay. The new module is imported into OpenSha, its theorems are included in the axiom audit, and tools/verify.mjs invokes the same native-game proof driver, without weakening or editing EndPlay. Fresh final gate evidence follows.
