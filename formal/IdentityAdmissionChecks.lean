import OpenSha.IdentityAdmission

open Lean OpenSha.IdentityAdmission

/-- A negative control must fail at the intended stage. Malformed JSON is
    an error in the caller, never evidence of a successful rejection. -/
private def admissionFailure (q : Request) : Option String :=
  if !planOK q then some "plan"
  else if !catalogOK q then some "catalog"
  else if !buildOK q then some "build"
  else if !gamesOK q then some "games"
  else none

private theorem failure_iff (q : Request) : admissionFailure q = none ↔ check q = true := by
  unfold admissionFailure check
  cases planOK q <;> cases catalogOK q <;> cases buildOK q <;> cases gamesOK q <;> decide

private def evaluate (q : Request) : Json :=
  match admissionFailure q with
  | some stage => .str stage
  | none =>
    Json.mkObj [
      ("schema",toJson q.schema),
      ("baseline",toJson q.production.length),
      ("requested",toJson (selected q).length),
      ("additions",toJson (fresh q).length),
      ("installed",toJson q.staged.length),
      ("initial",toJson (slots q.staged).length),
      ("rules",toJson (ruleIds q.staged).length),
      ("games",toJson q.observed.games.length),
      ("witnesses",toJson q.observed.witnesses.length),
      ("steps",toJson (q.observed.games.map Game.steps).sum),
      ("rejected",toJson q.observed.lean.rejected)]

def main : IO UInt32 := do
  let input ← IO.getStdin
  let output ← IO.getStdout
  -- Later lines are independent, shallow overrides of the first request.
  -- Reconstruct and decode a complete request on every trial.
  let base ← IO.ofExcept (Json.parse (← input.getLine))
  output.putStrLn (evaluate (← IO.ofExcept (fromJson? base))).compress
  repeat
    let line ← input.getLine
    if line.isEmpty then break
    let patch ← IO.ofExcept (Json.parse line)
    let q ← IO.ofExcept (fromJson? (base.mergeObj patch))
    output.putStrLn (evaluate q).compress
  return 0
