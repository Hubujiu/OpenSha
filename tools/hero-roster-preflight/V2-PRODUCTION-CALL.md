# Use the externally pinned append checker without bypassing specialist scope

**This is a structural/provenance checker only.** It does not send tasks, claim heroes, publish material, admit a release, or sign off a hero. No candidate-generated SHA is trusted. Keep the trusted tool branch, externally approved raw manifest/approval bytes and immutable Git references separate from the candidate. Obtain the exact SHA256 of the independent approval bytes from the reviewing coordinator (not from the code being assessed) and preserve prior proof/source records.

Run the default ordinary classification from the trusted tool checkout, with the candidate repository available for read-only Git object inspection:

```sh
node tools/hero-roster-preflight/manifest-v2.mjs --root <repo> --manifest <approved-manifest.json> --approval <separate-reviewed-approval.json> --approval-sha <coordinator-supplied-exact-SHA256> --head <candidate-commit> --checkout <actual-checkout-commit>
```

Exit 0 in default ordinary mode means **only** exact structural/provenance pass and no fixed critical file drift. It is not a dispatch permission, and not runtime, full formal, source-rights, media or independent acceptance. Continue the existing per-version actual game/negative/recovery checks, current-tree complete code/proof, source review, portrait/audio/line/playback independent review. A user release/merge still needs explicit approved workflow.

Exit 2 means do not admit the candidate to the ordinary path. For critical model/effect, engine kernel/projection, shared command/receipt/save/intent, status, conversion or formal proof/schema changes, use the explicit specialist gate with independent reviewed evidence and actual diagnostic/complete CI. Do not rerun in experimental mode to transform a specialist-required refusal into ordinary approval. Unrecognized source lineage, changed old proof, missing pin or false data likewise remains rejected.

For read-only diagnostics, the explicit suffix `--mode structure-experiment` can answer whether the exact registry/provenance checks pass while reporting critical path differences. It returns admission `not-requested`, never ordinary eligibility for a special candidate. Use this only to inspect and prepare work, not as a production bypass.

Real experiment run52157553393 observed 35/35 tests (27 unchanged historical V1 +8 V2) against approved 44→46 data. Explicit structure mode exited0/not-requested; default ordinary exited2/specialist-required on seven actual drifted critical files; missing external pin exited2. Critical list cannot be shortened by manifest data. 176 existing protected files and25 prior mandatory drivers were retained. Explicit diagnostic CLI438.321ms, ordinary refusal454.013ms (one sample only; not an end-to-end acceleration factor). **No genuine ordinary-admission positive yet identified.** Prior 46 was separately fully proven via specialist workflow; do not treat structural experiments as approval.

Production activation or a new scope must keep the externally reviewed trust process and all existing V1/individual gameplay, code/proof and final acceptance controls.
