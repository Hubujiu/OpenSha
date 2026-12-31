import OpenSha.ReleasedDraft

open Lean OpenSha.IdentityPool

/-- No host permutation, random samples or expected verdicts are inputs to
    the model. An optional complete observation exercises the replay check. -/
def evaluatePool (json : Json) : Except String Json := do
  let q ← json.getObjValAs? Request "request"
  let replay := if q.edition = 2 then OpenSha.ReleasedDraft.run q else run q
  match json.getObjVal? "actual" with
  | .ok value => return toJson (decide (replay = some (← fromJson? value)))
  | .error _ => return toJson replay

def main : IO UInt32 := do
  let input ← IO.getStdin
  let output ← IO.getStdout
  repeat
    let line ← input.getLine
    if line.isEmpty then break
    let result ← IO.ofExcept (Json.parse line >>= evaluatePool)
    output.putStrLn result.compress
  return 0
