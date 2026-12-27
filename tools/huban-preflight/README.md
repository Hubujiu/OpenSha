# Hu Ban native integration pre-registration checkpoint

Not a roster registration. No change to the 40-version shared roster, generated
code, live damage function, or existing Lean/kernel rules. This is a small
staged contract that preserves the old candidate's four skill routes while
requiring explicit authorization, not the old auto-first-seat selection.

- Exact base ed33f9a02985b8fd9f8f367cba17908419ca9a66, tree 76dc45fd6fb8cf72dee2ce5f2ec5486128ee7086.
- Source page https://wiki.biligame.com/msgs/胡班 (rev 30878), skill
  https://wiki.biligame.com/msgs/义烈 (rev 41807). Eligibility pinned to #51
  identity only. No current rank eligibility.
- Reuse #51 source 0d46381b88f6d78d16d187a22734ca1fbceaae88:
  engine/abilities/msgs-13511.ts blob 99a3dbe15e1873da6300a475a3c16fcd7be5da93;
  tests/msgs-13511.test.ts blob b3e4aaa4abf43fc906f5e842c751fadd13aa7592;
  formal/H213511.lean blob 5c9c2fb117fc26313d8de42872a172b9b89eaab9;
  tools/h209/13511.mjs blob c2065d41ec02cf26bd8665cfcd76a66388f554ec.
  #51 delivery docs/tasks/hero-bundles/deliveries/msgs-13511.json records
  seed 0, 267 moves, isolated guard/prevent/recover/pay, no native UI,
  old driver fixed first living seat. These are historical results ONLY.

## Live hooks not yet wired

- game.ts blob 6fb18ba520af0879a3377ad5b9fbe15b03d8105c: open this mandatory target prompt |
  after final general choice/deal, BEFORE first turn; suspend the existing
  start effect and resume only after authenticated Action choose. Reject
  cancellation/stale/wrong actor/dead seat; never use implicit first target.
  The offered target mapping and revision must come from actual prompt, not
  untrusted frame fields; persist ward and serials in replayed state.
- damage.ts blob 334f9978c65ff5bf03bd04f36cc1ac3bb01a003f: currently query/weather -> shield absorb ->
  armor rules/consumable disposal -> if (!amount) return -> updateVitals.
  Insert authoritative prevention after legal mitigation and before
  updateVitals; do not roll back lawful shield/armor effects. Confirm the
  exact rules ordering independently including shield and armor interactions.
  Record actual target/source/amount and monotonically sequenced occurrence,
  not raw damage intent; no fake receipt based on caller claims.
  Recovery is indexed by committed actual HP damage, not a proposed hit or
  repeated afterDamage reaction. A no-cue result must still commit its
  updated serial watermark. End settlement must draw one then lose HP
  (not damage) and clear its marker at that actual end boundary.
- kernel.ts blob 80025242de695a606d92151b5028ea5ad23bfde3: project explicit ward/marks/receipt,
  validate prompt during opening and all command/damage/HP/pile transitions
  plus equivalent Lean checker before enabling the hero. Need UI test of
  actual opening choice and cancel/invalid/stale refusal; real games and
  save/reload covering four routes, armor+shield, zero damage, actual
  private draw and marker reset. No proof/test suppression.

## Test scope

`node --test tools/huban-preflight/huban.test.mjs`. Tested the precise
module and test bytes from a data URL in Node 24.24.0, 4/4 pass; no game
runtime or Lean invocation. Synthetic transition boundary only, not an
authenticated live prompt / actual armor or shield trace. This is deliberately
not a native integrated or accepted version.

Art adaptation/distribution, independent approved recording, playback
and reviewer all pending. Do not mark complete or auto-assign.
