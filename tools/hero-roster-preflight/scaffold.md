# Append-only hero scaffold (read-only plan)

This additive zero-dependency tool reuses `checkConfiguredAppend` from the
existing structure checker. It generates exact proposals rather than
editing the working tree. It is deliberately not a skill engine, CI
approval, claim planner or a hero acceptance gate.

Input: a separately approved manifest with independently supplied SHA256,
referencing the immutable actual scope JSON and its independently supplied
SHA256; exact baseline commit and tree; exact row, display name, revision,
printed and derived symbols, source binding commit; and a real mandatory
driver commit/blob in the scope evidence. Example manifests in
`scaffold-fixtures` are replay fixtures of actual prior completed candidate
work, not authorization for any live integration.

```sh
node tools/hero-roster-preflight/scaffold.mjs \
  --root /path/to/isolated/OpenSha \
  --manifest tools/hero-roster-preflight/scaffold-fixtures/yue.json \
  --manifest-sha256 57e6cf7e6a23d4a9c7988dd8175280467661ae1c6af68ea43b1134d0ec195838 \
  --baseline-commit 9e128dde8909271dd65cae3763f6bec0de022b0d \
  --baseline-tree f050c1971d1f78152cc6434f11a1f87c9933a024
```

Fetch exact objects before running. All reads are Git object reads, not
unchecked working-tree inputs. No dynamic binding evaluation. Known literal
and bound-hero descriptors only; unknown layouts, stale baseline, mismatched
version/revision/source/driver proof pin, duplicate or ambiguous anchors,
and multi-candidate plans fail closed. The metadata is not a substitute for
human rule review or independent acceptance of the manifest.

Seven proposed files: native skill imports/list, generated roster, Lean
roster, standard registry, independent expected-roster/active fixture,
historical Qingjian exact suffix, and mandatory driver list. Full old roster
and ordering are preserved; old mandatory driver bodies are fingerprinted.
Actual new driver body is pinned, not generated. The output contains both
before and after exact content and SHA256. The consumer must check current
tree and per-file before hash before applying to a distinct authorized
candidate branch; use `validateProposedFiles` for exact proposed files and
driver bodies, and `rollbackProposal` for inverse proposals only after
checking all current after hashes. Never apply against a moved baseline.

Do not generate new skill semantics, kernel/state/decoder, response paths,
status codes, media, voice, test policies, witnesses, or actual driver
bodies. Additional legacy test-tail changes (such as Dai's fixed historical
indices) require specialist inspection and must not be dropped. The old
checker remains unchanged. Multiple candidates require a newly approved
ordered baseline and per-candidate evidence; no automatic merge or
acceptance of overlapping shared changes. Run actual per-hero tests,
negative controls, recovery/replay, and cumulative standard CI; visual
and rights acceptance remain independent.

Actual benchmark sources:

- Baseline 52 `9e128dde8909271dd65cae3763f6bec0de022b0d`.
- Yue `21e2fdea4113103659956a497bf85e0003de4d6e`: 29 diff paths (17 modified,
  12 added; +752/-14); seven generated paths (+11/-6) reproduce candidate
  byte-for-byte.
- Guan isolated source `88f0d6f5d11f2d0a61a025003447b527bbb021c4`: 33 diff
  paths (23 modified,10 added;+811/-19), isolated old roster check has
  exactly one expected formatting difference (Lean row indentation).
  Guan's separately approved cumulative scope has Yue as baseline and
  `0e4568f17958e603f9d4dda75afa1f97fb6c429a` as candidate; all seven generated
  files reproduce actual candidate bytes, not the entire tree. Old 33/34
  driver body checks are retained. Thus 14 file-edit occurrences, 22 added
  and 12 removed physical lines across the two comparable structures are
  mechanically proposed; this is not full development speed. The actual
  proof gates are still required.

Local Node24 fixture run on exact fetched source objects generated the
Yue/Guan plans in 256/277 ms (single observation), with four test cases
including the isolated Guan comparison and failure controls in 1.414 s.
No claim about model-token savings, actual developer speed, or future
candidate completeness.
