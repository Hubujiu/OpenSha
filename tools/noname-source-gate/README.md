# External source observation invariant gate (non-production)

Input is the published actual native source event observation from OpenSha observer receipt 8272735736f6f08fe74e50199e411ea62a64b60a, blob b3ab8cb3a0e383d482f2fb50dad3874f6045e2bf. The upstream source is Noname 8bacf20aa4be118c50b573678a53b12bf7e34280. This tool does not execute source JS, change rules, write Game state, or accept a trace as a proof of full engine correctness.

The independently verified observation checks event/parent/owner references and control/cost decision records. For the explicit **oracle-nested-v1** profile (the three existing single-root actual source fixtures), it additionally checks continuity of the active event, exact first entry/direct child, strict return to parent, complete nested observation, selected control being consumed by the next same-parent same-owner actual trigger, and accepted/rejected cost decision ordering within the trigger. These are observation consistency properties. A whole game can have different event topology; the profile is not an inferred universal scheduler rule.

A source history ordinal is not an authorized game revision, a control menu result is not an authenticated player command, a successful cost decision is not physical payment, and a finished root is not a whole-game terminal result. The gate therefore always holds these six claims until the corresponding state/command evidence is available:

- Authenticated legal actor/action and exact native revision with the actual legal menu and accepted/rejected engine commit.
- Physical card uniqueness only from a trusted complete distinct physical identity universe and every relevant zone (including private hands, equipment, judge, ordering, discard, draw, storage, removed and other configured locations); virtual cards distinguished from physical IDs.
- Zone conservation only from complete before/after snapshots and actual physical source/destination, creation/removal receipts.
- No duplicate physical payment only from a unique confirmed cost identity, exact command/revision, actual transfers and current custody. A cost boolean is insufficient.
- Legal terminal only from an actual native game-over result plus complete role/life/mode and victory-rule evidence.
- Formal equivalence only from the complete relevant state/action projection and actual separately checked proof.

The observation-only profile leaves stack/consumption checks on hold unless an explicit bounded profile is selected. Unknown fields cannot add an unverified physical state claim. No input Boolean can manufacture artifact provenance. The pinned artifact byte comparison establishes that the fixture is exactly what was saved in the prior source-observer receipt, not cryptographic proof of arbitrary future live observations. Raw private event logs must remain host-side; reports contain counts and violation locations, not card details.

Run with Node24:

    node tools/noname-source-gate/verify-fixture.mjs /path/to/pinned/Native-Source-Observer-Actual-Traces.json /path/to/pinned/native-trace-observer.mjs

The fixture test requires three actual source observations (51 events, 99 active switches, 19 source action records, 3 control consumptions, 4 accepted cost decisions before content, 1 declined cost with cancellation/no content); all six global checks remain HOLD and productionEligible is false. Deliberately mutated source observations must reject, including temporal controls which the original structural observer validator accepts. The focused workflow fetches only these exact two code/data paths. It tests the external gate against the previously captured actual source traces, not a new upstream full-game run or Lean equivalence.
