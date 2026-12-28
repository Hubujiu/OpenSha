# Noname source shape compiler (experimental GPL tooling)

Upstream is [libnoname/noname](https://github.com/libnoname/noname), commit
`8bacf20aa4be118c50b573678a53b12bf7e34280`, tree
`295b698d6407be077fbb1d3b25c6d5237e4f1490`. The upstream authors and license
remain credited; see NOTICE and exact per-file Git blob lock. OpenSha GPL
base is ffd950bf68bb80f1d1678d8bd6c2f433e7190893. No upstream music, voice,
image, or media asset is fetched or included; only the listed JS source and
license are needed. The Acorn dependency (8.15.0, MIT) is separately pinned.

## Reproduce

Prepare a **code-only** upstream checkout for the exact commit using the
65 paths in `upstream-lock.json`. The CI workflow fetches with a blob
filter and exact sparse paths, plus the license; it deliberately never
downloads media. Set `NONAME_CODE_ROOT` to the directory above apps/.
Then:
```sh
cd tools/noname-ir
npm ci --ignore-scripts --no-audit --no-fund
npm test
node cli.mjs --source-root "$NONAME_CODE_ROOT"
node cli.mjs --source-root "$NONAME_CODE_ROOT" --skill sp/xiaoguo
node cli.mjs --source-root "$NONAME_CODE_ROOT" --skill sp2/nhxianshou
```
Use `--include-nodes` for static node-level provenance, all fields,
references, unresolved dependencies, and all unsupported field occurrence
counts; `--emit-ir --include-nodes` adds finite IR for syntax-accepted
nodes. A selected skill with unsupported shape exits 2. Corrupted blob /
unknown or duplicate path / missing file fails; file inputs are locked
and source is parsed, never dynamically evaluated by the compiler.
Code-only source fragments are executed in a constrained mocked API
*only* by the differential fixture on the exact pinned selected sources.

## Contract

The upstream internal skill ID is the truth source. Do not match names or
Wiki page IDs. IR schema `opensha.skill-ir/2` is described by
`skill-ir.schema.json`; the old proof compiler is frozen byte-for-byte as
`legacy-ir-converter.mjs` (SHA256 ef78ffe6b2af95ee3c1bce7198d8b9b15b05fc53020fc4adfc8d7d75edd31ca5),
old schema /0. The /1 compiler is frozen byte-for-byte as `previous-ir-converter.mjs` (SHA256 dc33368e474a141edeb43384969909ed3623c99081ceb044c068dd9a65686a95). Older adapters must reject /2 until explicitly updated and tested. Envelope binds the exact source file/blob/property SHA. Top-level
and nested definitions are inventoried separately; group, inherit,
sourceSkill, derivation and nested links are resolved only as static
references, never treated as executed or approved. Ambiguous and missing
references remain hold. The human/AI/presentation metadata is preserved
by exact source hashes and explicit capabilities, not substituted with
model guesses; audio metadata never loads actual sound.

Lowering includes simple trigger/active phase, literal usage limit,
explicit one-target selection requiring upstream target policy, narrow
optional chooseBool cost and target binding, short-circuit conditionals,
literal/conditional draws, contextual damage, add/remove mark operations,
and bounded discard choices. Unknown active timing, dynamically computed
costs/targets, arbitrary JS, rule mods, and complex dependencies reject.
Implicit event semantics, visibility, log order, optional AI decisions,
turn-usage policy, state and resume must still be implemented/proven in
the target adapter. All output has `productionEligible:false`.
None of these counts means an implemented full character or a real
Noname runtime/playable OpenSha hero.

Actual benchmark on exact 65 input JS files: 6,223 top-level definitions,
3,644 nested definitions. Legacy /0 accepts only 8/6223 syntax shapes;
/1 accepts 21/6223 (0.337%), /2 accepts 23/6223 (0.370%) + seven nested syntax shapes. Static references:
6,107 unique resolution edges, 111 missing, two ambiguous; not the
hero-catalog printed-skill reference metric. Inventory preserves all
field occurrences and all behavior method/AST type occurrences separately
from the first compiler rejection. The greatest remaining shared blockers
are dependency/lifecycle semantics, active/card selection, cost, rules
mods and source event roles; do not inflate coverage by discarding fields.

Differential 61/61 cases (46 older + 15 new) compare actual pinned
source functions and generated IR with independent source trigger reads
and explicit scripted human choices. Previous actual source cases:
- sp2/nhxianshou: active once-per-turn interface, healthy target draws two,
  injured draws one, wrong phase/repeat/dead target rejected in bounded fixture.
- sixiang/stddingyi: optional cost chooses on the event player, only when
  no equipment, acceptance/decline and target binding.
- offline/pkwuku: early-return guard for equipment use, mark below three
  increments; other card/triple mark/wrong event do not.
This is not an end-to-end upstream engine test or a formal proof. Source
engine scheduler defaults/AI/target policy are explicit requirements;
mock input constraints are not assertions of full API equivalence.
The source API defaults for damage/discard/log order were examined at
player.js 4351b4824b6c4b7128d1009d9c981271734c78fe and content.ts
b8bbd780a0085f8d6a9ae54787bf9583e8633bc0. Old OpenSha mobile-Wiki
compatibility is not overwritten. In particular, upstream SP xiaoguo
accepts any discardable hand card, while old Wiki classic fixture accepted
basic cards only. Neither old compatibility nor same-name skill is a
proof of upstream equivalence.

The full requested scope is not complete: no direct whole-engine binding,
no deterministic implementation of unknown JS, no real full-game or
Lean verification here, no AI behavior equivalence, no media. See separate
engine adapter and QA gates.

## /2 target selection and explicit reservation/payment

Actual new source cases: offline/tybenxiang selects one other target under a forced chooseTarget and draws three; SP/pxhefei uses chooseonly to reserve one or two discardable hand/equipment cards, performs exactly one explicit initial content discard, then draws the selected count. Fifteen additional source-fragment cases include forced decline/self/dead target rejection, wrong event source, no target, duplicate/locked/foreign/excess card rejection, decline without payment, and wrong skill grant/empty hand guard. Source player.js verifies chooseTarget default [1,1], library/index.js blob 7f87dd7b19c2ab8d5e029d61e127353fdd0b81d5 verifies notMe, and content.ts verifies result.cards/result.targets transfer. Unknown hooks, dynamic predicates and real reservation/ownership/auth remain target capability requirements. Do not equate mock differential with actual game engine. Scope coverage increased by only two top-level shapes on the same 65 blobs; no artificially loosened gates.
