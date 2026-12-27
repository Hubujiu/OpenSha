import OpenSha.State
open Lean OpenSha

def field (j : Json) (key : String) : IO Json := IO.ofExcept (j.getObjVal? key)
def decode (j : Json) : IO OpenSha.Frame := IO.ofExcept (fromJson? j)

def main (args : List String) : IO Unit := do
  let [path] := args | throw (IO.userError "expected fixture path")
  let root ← IO.ofExcept (Json.parse (← IO.FS.readFile path))
  let ordinary ← decode (← field root "ordinary")
  unless ordinary.pilot.chenCards.isEmpty && ordinary.pilot.chenTargets.isEmpty && ordinary.pilot.chenPaid == 0 &&
    ordinary.pilot.chenRetrials.isEmpty && ordinary.pilot.chenPending.isEmpty && ordinary.pilot.chenRewards.isEmpty &&
    ordinary.pilot.chenJournal.isEmpty do throw (IO.userError "ordinary defaults")
  let pay ← decode (← field root "pay")
  unless pay.pilot.tag == "chenPay" && !pay.pilot.chenCards.isEmpty do throw (IO.userError "actual pay")
  let target ← decode (← field root "target")
  unless target.pilot.tag == "chenTarget" && !target.pilot.chenTargets.isEmpty && target.pilot.chenPaid > 0 do
    throw (IO.userError "actual target")
  let retrial ← decode (← field root "retrial")
  unless retrial.pilot.tag == "chenRetrial" && retrial.pilot.chenPending.any (fun p => p.card > 0) &&
    !retrial.pilot.chenRetrials.isEmpty do throw (IO.userError "actual retrial")
  for n in [0,1,2,3] do
    let actual ← decode (← field root ("kind" ++ toString n))
    unless actual.pilot.chenJournal.any (fun j => j.kind == n && j.card > 0 && j.start <= j.«end») do
      throw (IO.userError ("actual journal " ++ toString n))
  let negatives ← IO.ofExcept ((← field root "missing").getArr?)
  unless negatives.size == 80 do throw (IO.userError "missing negative set")
  for neg in negatives do
    let label ← IO.ofExcept ((← field neg "label").getStr?)
    let frame ← field neg "frame"
    match (fromJson? frame : Except String OpenSha.Frame) with
    | .ok _ => throw (IO.userError ("unexpected decoder acceptance: " ++ label))
    | .error reason => IO.println ("rejected " ++ label ++ ": " ++ reason)
  IO.println "actual Chen Frame FromJson: 8 accepted; 80 omissions rejected"
