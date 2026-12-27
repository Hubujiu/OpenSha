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
