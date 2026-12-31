import OpenSha.IdentityPool

open Lean OpenSha.IdentityPool

/-- No host permutation, random samples or expected verdicts are inputs to
    the model. An optional complete observation exercises the replay check. -/
def evaluatePool (json : Json) : Except String Json := do
  let q ← json.getObjValAs? Request "request"
  match json.getObjVal? "actual" with
  | .ok value => return toJson (check q (← fromJson? value))
  | .error _ => return toJson (run q)

def main : IO UInt32 := do
  let input ← IO.getStdin
  let output ← IO.getStdout
  repeat
    let line ← input.getLine
    if line.isEmpty then break
    let result ← IO.ofExcept (Json.parse line >>= evaluatePool)
    output.putStrLn result.compress
  return 0
