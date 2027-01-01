# Current rules regression fixtures

The three `*-prefix.json` inputs contain a seed, an ordered test lineup
and public commands. [verify-rule-replay](../../verify-rule-replay.mjs)
plays them from a fresh table. They exercise a prohibited response,
a delegated evasion and the transfer of a conversion's physical cost.
They contain no trusted state or rule dictionaries.

## Identity draft checkpoints

`openings.json` records opening behavior from commit
`04a801bb2f3f59235eef3e7c3dbd9dd3f23eeb74`. Its 88 rows cover six stock
layouts, 78 single-version test layouts, one named composition, the full
installed pool and two released openings (default and reversed).

For each id and seed, build the scenario at the recorded commit. Choose
index `revision % legalActions.length`. Feed the compact JSON array of
RNG state, prompt and legal actions before each draft choice into SHA-256.
Finish with the compact JSON array comprising the commands, first seat,
RNG state, each player's role, profile, HP and hand as a tuple, and the
first shuffle. No line separators or save headers are included.
[identity-boundary.test.mjs](../../identity-boundary.test.mjs) compares
each digest and cold restores every draft step using the current codec.
