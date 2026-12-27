# I3 independent native validation receipt

This evidence is bound to **404c4f1001a25375e60a0933c086942b2c7a8041**, independent branch `codex/hero-self-integrate-cohort-i2b`, integration baseline 2b154b032cad19b8a85bb70f879814f2ee46b2ab, associated draft #62. It is not remote CI, shared I admission, ranked qualification, art/voice authorization, or final acceptance.

Independent Linux Dot resource, Node 24.24.0, NSH 0.9.0 (24aaed6), Lean 4.19.0, TypeScript 7.0.2.

Reproduce in a fresh checkout of the pinned commit using repository-pinned tooling:
```sh
git checkout 404c4f1001a25375e60a0933c086942b2c7a8041
nsh --version
lean --version
node tools/ci.mjs code
node tools/ci.mjs proof
```
The locally executed source tree was verified by `git fetch origin refs/heads/codex/hero-self-integrate-cohort-i2b` plus `git diff --exit-code FETCH_HEAD`, with zero differences before this documentation-only commit.

Actual outputs: `PASS code 64.8s`; native headless **793/793** (58.2s); exact IDs for 181 initial and 5 acquired-only skills; repository audio and CLI gates passed (not character recording playback). `PASS proof 235.6s`; audited 2367 theorem declarations, matched 17664 Lean/host VM outputs, generated source exact equality. No waived assertions. Long synchronous NSH call interrupted in first attempts; same complete replay was converted to yield at 32-move boundaries, then passed. Lean extension proof projection preserved preexisting constraints after adding ledger; full build passed.

Exact source blob identifiers:
- `tests/h110-cohort.ts`: 26ecb945634fd0551fb620fb49fc934d3272e002
- `tests/h110-cohort.test.ts`: 20e064c8d645b67895b6d82a09152de0af4427f7
- `formal/OpenSha/Extension.lean`: 9e357035d07b6a1596911255f9a01eb16f3ed7e0
- `engine/abilities/h110-cohort.ts`: c79d1f8ed8dac1d67728a28c01a4726c55e17495
- `formal/OpenSha/Kernel.lean`: a5f8ac851810cb3d4cbff7bed3f46191bf60d249
- `tools/verify-h110-cohort.mjs`: 36752fdb3f972aa1dfc97d7fa35774819e842ca0

## Identity game evidence
Every row below contains one legal five-seat actual complete match accepted by the Lean rules binary, not selected excerpts; terminal saves restored and compared exactly. No private replay data committed.

| Version/revision | Seed/policy | Moves | Result | Individual evidence |
|---|---|---:|---|---|
| msgs-1541-classic / 35819 马岱 | 2 accept | 117 | 反贼 | sk-1539 pure distance (2 nontrivial target comparisons); sk-1540 three native accepted private offers, 2 heart/damage, 1 non-heart max HP replacement instead of damage; 3 exact public voice route requests; actual death route |
| msgs-1541-classic / 35819 马岱 | 2 decline | 160 | 主忠 | 6 private offers declined; zero judgments, skill speech, or replacement |
| msgs-3345-classic / 41572 吴懿 | 0 | 90 | 反贼 | 5 sk-3346 public events; 2 additional-target uses, 1 armor-ignore window; 10 fabricated/erased ledger rejections; actual death route |
| msgs-3345-classic / 41572 吴懿 | 1 | 447 | 主忠 | 49 sk-3346 public events, 7 additional-target uses, 6 armor-ignore windows, 98 ledger negatives |

Total 814 native submitted movements, 814 stale+814 foreign command rejects, 9 duplicate-target rejects, Lean independently rejected 8 modified traces (foreign draft twice; forged count, erased count, duplicate targets each Wu Yi seed). Four entry/result and two death route observations. Three skill checkpoint restores; terminal restore all four. Voice routing is exact-ID metadata only; approved character files absent, **zero real audio playback**.

## Remaining gaps / not final acceptance
Wu Yi non-Slash damage armor handling and own-turn counterspell counting are not included in this pinned revision; a subsequent independent candidate must supply actual positive/negative evidence. Fourth target when combined with Halberd remains unresolved, do not claim complete. Ranked eligibility, approved art, visual review, lines, authorized audio files and physical playback/subtitles still require separate acceptance. 29 existing versions preserved, 31 candidate-only entries (not same as later shared 30-version I). No merge or deploy.
