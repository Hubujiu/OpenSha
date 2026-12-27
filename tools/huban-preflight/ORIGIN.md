# Deterministic provenance experiment

The local host witness checker validates consistency, not independent raw
damage origin. A real counterexample is constructed from the first guard
choice: no genuine damage exists, but a fully self-consistent additional
prevention event/receipt/mark can pass checkHu. The diagnostic asserts
that this known gap is visible. No forged evidence is delivered as acceptance.

The canonical replay test instead starts from a sealed scenario and seed,
uses authenticated revision-stamped actions restored from canonical save
data, and recomputes each decision's before/after stack, HP/status deltas,
movement, hit receipts and event window from the trusted actual engine. It
rejects the same fabricated tuple. The test then recomputes every transition
of three genuine complete games against their recorded projections.

This establishes deterministic origin relative to the trusted exact engine
and canonical action history, not independent semantics in Lean. A faulty
or modified engine can still consistently compute a wrong result. The
minimum missing formal component is an independently checked effect-stack
interpreter covering each action's generated effects, rule amount query,
armor applicability and every hit's consumption. Neither host matching nor
standalone arithmetic replaces it. No full replay theorem, registry, UI,
media or whole-hero acceptance here.
