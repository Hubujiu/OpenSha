# Cumulative I3 roster compatibility repair — pending CI

Actual #81 fixed f299dfdbe0c83a69130da26a17a61fcd911f805d, run 52139112072/job 161223626827, 825/829 tests passed, four failed before proof. Retrieved JUnit established exact failures in caoang-pilot, h110-cohort, qingjian-migration and zhou-classic-pilot. All four failed on previous fixed total 35 or Qingjian-last checks. The H110 old key-prefix check would also become wrong if new active registrations were inserted mid-prefix. No claims of independent candidate acceptance.

This fix is stacked ONLY on cumulative 3b9815bcb24a6c1418de31e2bcfa072b2772ff35. Changes:
- Preserve original runtime registry and active map insertion order, append new exact Mou Cao and classic Cao Ren after Qingjian, while retaining their strict H4 profile/eligibility checks.
- Fixed independent 35-row roster fixture from 803e829 verified Git text, including all exact skill arrays/hp/factions/genders, plus exact ordered two appended rows. Also freeze original runtime active order (derived from fixed source/bindings), followed by the two append IDs. No use of runtime roster to compute the expected fixture. Exact array equality, entry counts, all registry key lookup, unknown alternate and no implicit legacy alias, and uniqueness. Old H110 first30 check remains unchanged; original individual old-version games/restores, Qingjian exact 34-prefix and isolated skill tests remain. No switch to loose minimum count or ignoring old order.
- New two-version exact profile, wrong revision, missing skills, alias, 4 seats, custom pack, mixed pilot, duplicate key, save restoration and distinction from SP Cao Ren regressions.
- No change to rule, Lean, generated rows, or original branch #81. All retained and new direct skill/replay drivers unchanged.

One final cumulative full code+proof needs actual run against this exact repaired source. Until then 36/37 are unverified. No media/rights/playback/formal per-hero approval, no merge or deployment.
