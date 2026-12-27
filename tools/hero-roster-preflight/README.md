# Exact roster compatibility preflight — structure only

Purpose: stop the specific real #81 failure class before installing NSH/Lean or launching the full code/proof job. Tiny Node + Git, no dependency, no TS import/exec, no artifact/provider/task/ledger effects. This narrow parser is **not** a general TS checker: it recognizes the exact 35-version registry shape and explicitly declared append scopes below; other edits demand review. Do not approve unsupported variants by relaxing the check.

Pinned inputs:
- Baseline 803e829eca6afa61c1c884edd52223120c4918b4, code tree bf10c65 with documented full proof. Exact old 35 generated rows, original runtime active order and old registry blocks. Attributes and skill lists preserved along with key sequence.
- Actual #81 f299dfdbe0c83a69130da26a17a61fcd911f805d (825/829 actual, four old total/last-element failures, proof not run). Its synthetic CI checkout da12554669dce4f44ea4fdb02e1fa0578bb57523 and head tree 0716629d0ede9dc926107d2cb7125ae71cfd02ed are independently attested by coord. Test demands same Git tree and head ancestry, not only labels.
- Exact #87 repaired structure positive 340148bf43dbdfbfe8a0a1863ba40377d64c230f / tree b8c5382f6e11f7b07f268e74d8008a19086336df (structure positive only; actual full code/proof remains a separate fixed-tree gate). The positive test uses the actual head Git object; it does not claim a synthetic checkout was run.
- Scopes baseline (no append), mou (only 4647@37645; historical failure control), mou-ren (append exact 4647 then 1990@34822). Exact producer binding Git bytes, generated rows + declared keys, append position, old test contracts, independent fixture rows and active order, no duplicate/alias/order drift. Hard-coded scalar totals in the affected old tests after append, Qingjian-last assumptions and unrecognized registry source all reject. No test source is ever executed.

Fetch fixed Git objects (normal full Git checkout recommended) and run:
```sh
git fetch origin 803e829eca6afa61c1c884edd52223120c4918b4 f299dfdbe0c83a69130da26a17a61fcd911f805d da12554669dce4f44ea4fdb02e1fa0578bb57523 340148bf43dbdfbfe8a0a1863ba40377d64c230f
node --test tools/hero-roster-preflight/index.test.mjs
node tools/hero-roster-preflight/index.mjs --head 340148bf43dbdfbfe8a0a1863ba40377d64c230f --scope mou-ren
```
CI should execute the last command **before** NSH/Lean download, using the actual immutable PR head and `--checkout "$GITHUB_SHA"` after fetching both exact objects. An unrelated/mismatching synthetic checkout tree fails closed; this is deliberately stricter than just matching a claimed head. Exit 2 means preflight rejected, not a proof failure. A green result still requires all unchanged NSH/Lean/real replay, independent media rights and approval gates; never count a hero because this passes.

Tests use actual Git source of three fixed candidates plus in-memory mutations (changed old row, order, duplicates, wrong scope/skill, inserted early registry, weakened fixture, stale tests, source mismatch, different checkout). Actual Node execution and timings on this exact tool tree are pending until an authorized runner produces a receipt. The reported elapsedMs is local Git text preflight time; neither a Lean avoidance duration nor a universal speed ratio. Compare only the previously observed #81 wasted setup/test time and actual preflight cost, and distinguish runner platform and cold/warm cache. No external effects.

## Explicit second baseline: i37-zhen

The previous actual #87 gameplay candidate 340148bf43dbdfbfe8a0a1863ba40377d64c230f is the immutable 37-row baseline, not a regenerated/relaxed 35 baseline. Known new scope i37-zhen permits only one exact append: msgs-12405-classic @35521, sk-12406/sk-12407, pinned binding blob 2b3d04f9547528ca61da1f0cd3d4dcc65ce5431d from #86 verified source cdd78a395da031a33bc16707a8542b3d50db311e. Actual source candidate 173d257778f57f9a4d3a4833e645c5c0071be028 / tree 8b4e432feb1acb3a5b9a525905e4cd69e0abe0de. Old 37 generated and Lean roster exact rows/order, entire prior registry source except exact import+append expression, prior producer bindings, entire old fixture assertion body and four unchanged old test files, and exact suffix append in the fifth are verified. New producer source binding is checked against actual Git object. This scope has no automatic generalization or media/feature approval. The old #81 failed/old35/#87 positive tests still execute unchanged. For future scope add expressly approved exact row(s), source ref/blob and exact permitted source edits, not permissive matching.

```sh
git fetch origin 173d257778f57f9a4d3a4833e645c5c0071be028 cdd78a395da031a33bc16707a8542b3d50db311e
node tools/hero-roster-preflight/index.mjs --head 173d257778f57f9a4d3a4833e645c5c0071be028 --scope i37-zhen --checkout 173d257778f57f9a4d3a4833e645c5c0071be028
```
Self checkout is a source-structure control, not proof of a PR merge checkout or full NSH/Lean success. Wait for actual light CI; do not count 38 as completed from the source check.

## Explicit 39 cumulative scope

i37-zhen-chun permits exactly old37 + already named Zhen Ji + classic Cao Chun msgs-2475-classic revision38255/skill sk-2476. Actual fixed 111ab29c1c29c81fd7dca59c2502c69ce8ae6bb5/tree572dd5a682b19ed6a0d3914dc5a026bf2f865817. Chun binding abba7b68f5dcdf5d5ada5705cd6a7cd1b39c9590 is independently reconstructed from exact #61 65f039742f8de9929302607dd711c85a4a1025d7 producer patch H4B-cao-chun-f54ab7f.patch SHA256 666343cc9fc97f492fad0c9b7f7e1571d87e2bb187c0f6e985dc22c04e8c50f3, not guessed from target. Both exact source paths/blobs checked. Existing 38 scope, #81 negative and #87 positive stay active; wrong second version/order/skills/old37 attributes fail. Scope is strictly declared; this quick extension precedes a separate manifest abstraction, to avoid blocking production.

```sh
git fetch origin 111ab29c1c29c81fd7dca59c2502c69ce8ae6bb5 65f039742f8de9929302607dd711c85a4a1025d7
node tools/hero-roster-preflight/index.mjs --head 111ab29c1c29c81fd7dca59c2502c69ce8ae6bb5 --scope i37-zhen-chun --checkout 111ab29c1c29c81fd7dca59c2502c69ce8ae6bb5
```
