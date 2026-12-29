# Ability inventory

Resolve the current TypeScript `Effect` union and connect skill declarations to inspectable source evidence. This tool does not execute repository modules.

```sh
npm ci --prefix tools/ability-inventory --ignore-scripts
node tools/ability-inventory/index.mjs --write
node tools/ability-inventory/index.mjs --check
node --test tools/ability-inventory/index.test.mjs
```

The only dependency is TypeScript 5.9.3, fixed in the lockfile. No workspace-specific toolchain path is required. Generated artifacts are `docs/unified/ability-inventory.json` and `.md`.

The checker resolves imported aliases, nested unions, and intersections. A missing import or nonliteral `kind` aborts generation. Each kind records declaration shapes, typed or candidate construction sites, and typed dispatch references. A kind comparison may be validation rather than an executing handler, so it is never labeled a proof of implementation.

Product skills come from the unified catalog and current binding declarations. Training profiles, generated trial actors, lab rules, awakening grants, conditional public skills, and unresolved dynamic acquisition paths are counted separately. Internal subcommand names from broad `has(p, e.name)` parameter types are not counted as additional skills.

Skill mappings resolve string constants, imported aliases, binding-record `key` properties, array destructuring, bounded `map`/`flatMap`, and declarative data factories. The extractor interprets a small AST subset rather than executing JavaScript. Data-factory validation branches that only throw are skipped for extraction; this locates a candidate reference and never certifies runtime admission. Broad union-valued parameters are not treated as references to every member of the union.

Executable references select the nearest containing `if`/`case` region, then follow statically resolved local and ability-helper calls, including nested callbacks. Generic engine host functions are recorded as boundaries rather than recursively expanding the entire game dispatcher. Remaining branches are path-insensitive, callbacks can be unresolved, and calls are not specialized by argument values. Every mapping states this precision explicitly.

Source identities normalize Node's native separators and TypeScript's forward-slash paths before source lookup and call-target membership checks. Windows drive and UNC paths compare without case sensitivity; case-sensitive POSIX paths remain distinct. Relative report paths always use `/`. The tests use real TypeScript import resolution over virtual Windows filesystems, so drive/UNC, case and separator regressions can also fail on Linux.

Mappings separately record typed Effect constructors, native host calls, and syntactic member/container mutation candidates. A skill that directly changes a flag or calls a host draw function can legitimately have zero Effect constructors. Mutation candidates can include local arrays, so these locations are evidence to review, not a state-transition proof. Unresolved mappings and zero-Effect mappings are distinct inventories. Native kinds stay `legacy/native`, even when an atomic operation can lower to that backend.

`--check` compares both artifacts, including hashes of the exact source text parsed by TypeScript. Re-run generation after all concurrent edits finish, review the diff, then run the check. Tests cover imported-kind drift and omission, unresolved imports, open discriminators, helper-call mapping, binding objects, declarative factories and destructuring, sibling-branch isolation, broad query-union rejection, host boundaries, and mutation-only skills.

Schema 3 records the executing case in `advance` or `resolveEffect` separately
from other typed references. Generation requires a typed producer and exactly
one case per Effect kind. Grouped switch labels share their implementation.
The per-case `runtimeBehavior` records possible helper calls, host operations,
writes and downstream Effects. These sets overapproximate control flow.

The skill graph also checks installed rules against actual stock and
profile packs, including binding, ID, dispatcher, and lowered operations.
A version and short skill ID may be joined only with an unambiguous module
witness. Query-only returns must use the resolved loadout predicate. Callback
parameters require concrete function arguments at every visible direct call.
The full candidate list for a shared callback is retained for audit. Inline
closures stay with their caller for Effect and mutation analysis.

A new unresolved skill, a missing runtime case, or an indirect call at a
runtime case fails the inventory gate. Dynamic acquisition and name lookups
remain separate explicit lists. Static closure does not establish semantic
equivalence, branch coverage, or the safety of arbitrary future content.

## Shape and lookup evidence (schema 4)

Each `shapes[]` item retains field types alongside required and optional
keys and sorted literal sets. A typed producer has zero-based
`shapeIndices` into the same kind. `viaSpread` identifies an object which
inherits its discriminator. When a producer constructs a union, `payloads`
records its stage arguments, shape index and any direct forwarding calls.
Every shape needs its own producing expression or typed stage argument.
A declaration, an unrelated literal, or a bare factory return union cannot
satisfy that check. This establishes a source site, not runtime reachability.

Laboratory modifiers and the small `actOn` / `sequence` / `askOwner`
builder grammar are checked against their declarations. Dynamic skill
queries retain their lexical context, predicate and finite literal callers
where available. The original `unresolved` lists describe the limits of
the static pass. Runtime domains and non-queued effects are classified
separately in the P0 map.

Both a skill and a dispatch case retain `producerRefs`, keyed by Effect
kind. Each value contains zero-based indices into that kind's `producers`.
Positions are one-based lines and columns. The fixed point tracks sites,
so two calls on one line, or two helpers returning the same kind, remain
distinguishable. A skill's `effectKinds` also includes installed backends.
These have separate rule and operation evidence in the [P0 map](../../docs/unified/p0/README.md).
