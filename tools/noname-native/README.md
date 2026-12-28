# Native IR lowering proof of concept

GPL-3.0-only. Two exact source IR /0 fixtures (Noname 8bacf20, standard biyue/jizhi) regenerate their old native rules through a whitelist adapter. This is a test-only compiler endpoint: it does not change the current production roster or activate a new skill. The original pinned compiler produced the frozen IR and receipt; the independently developed AST compiler belongs to tools/noname-ir. The test rejects /1 until it is explicitly adapted.

Run with Node 24 and a clean sparse checkout of historical reference OpenSha 0e4568f17958e603f9d4dda75afa1f97fb6c429a containing only engine/ and standard/, preserving the git metadata:

    node tools/noname-native/reproduce.mjs /path/to/pinned-historical-checkout

This verifies the historical exact tree, regenerates the native rulepack, requires byte equality, rejects 15 unsupported or tampered inputs, and executes a real comparison between two independent native modules. Expected deterministic traces/save hashes and counts are committed; measured submit time is informational. Historical snapshots are fetched by reference, not copied into this branch. No upstream executable JS, music, voice or image files are fetched in this test. Source compiler and historical native mechanics are separate from upstream runtime parity.

The three complete games (444 steps, 1626 scanned steps), 13 skill windows, 26 branch choices, 29 cold restores, 156 invalid submissions, 13 hidden prompts, ordinary trick and actual delayed trick control demonstrate a narrow state-mechanics projection, not upstream AI, scheduling, presentation or general compatibility. See api-matrix.md for held semantics. Do not use this tool as an untrusted runtime or a production skill registration path.
