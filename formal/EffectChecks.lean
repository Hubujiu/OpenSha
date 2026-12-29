import OpenSha.EffectTrace
import OpenSha.EffectSettlement

/- Line-delimited requests. No expected answers, exit codes or TypeScript
   verdicts are accepted as premises by either executable specification. -/
open Lean OpenSha

def evaluateEffect (json : Json) : Except String Json := do
  let domain ← json.getObjValAs? String "domain"
  let input ← json.getObjVal? "input"
  match domain with
  | "trace" => return toJson (EffectTrace.report (← fromJson? input))
  | "stack" => return toJson (EffectPort.check (← fromJson? input))
  | "physical" => return toJson (EffectSettlement.check (← fromJson? input))
  | _ => throw "Unknown Effect domain"

def main : IO UInt32 := do
  let input ← IO.getStdin
  let output ← IO.getStdout
  repeat
    let line ← input.getLine
    if line.isEmpty then break
    match Json.parse line >>= evaluateEffect with
    | .error error => throw (IO.userError error)
    | .ok result => output.putStrLn result.compress
  return 0
