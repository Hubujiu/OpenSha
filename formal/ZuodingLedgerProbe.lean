import OpenSha.Kernel
import OpenSha.Zuoding
open Lean OpenSha

structure ZuodingPair where
  seed : Nat
  before : OpenSha.Frame
  entry : OpenSha.Entry
  deriving FromJson

structure ZuodingNegative where
  label : String
  pair : ZuodingPair
  hold : Option Nat
  deriving FromJson

structure ZuodingMissing where
  label : String
  frame : Json
  deriving FromJson

def zuodingAudit (p : ZuodingPair) : Bool :=
  Kernel.accepts p.before p.entry && Zuoding.ledgerMatches p.before p.entry.next p.entry.action

def main (args : List String) : IO Unit := do
  let [path] := args | throw (IO.userError "expected real game ledger fixture")
  let json ← IO.ofExcept (Json.parse (← IO.FS.readFile path))
  let cases : Array ZuodingPair ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "cases")))
  let negatives : Array ZuodingNegative ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "negative")))
  let wire : Array OpenSha.Frame ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "wire")))
  let missing : Array ZuodingMissing ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "missing")))
  unless cases.size > 0 && negatives.size == 24 && wire.size == 6 && missing.size == 48 do
    throw (IO.userError "incomplete real witness set")
  for p in cases do
    unless zuodingAudit p do throw (IO.userError ("actual Zuoding witness failed seed=" ++ toString p.seed ++
      " stamp=" ++ toString p.entry.action.stamp ++ " kernel=" ++ toString (Kernel.accepts p.before p.entry) ++
      " damage=" ++ toString (Zuoding.damageOK p.before p.entry.next) ++
      " ledger=" ++ toString (Zuoding.ledgerMatches p.before p.entry.next p.entry.action)))
  for n in negatives do
    if n.hold.isSome && n.hold != some (Zuoding.holdCode n.pair.before n.pair.entry.next n.pair.entry.action) then
      throw (IO.userError ("wrong hold classification " ++ n.label))
    if Zuoding.ledgerMatches n.pair.before n.pair.entry.next n.pair.entry.action || Kernel.accepts n.pair.before n.pair.entry then throw (IO.userError ("Zuoding negative accepted " ++ n.label))
    IO.println ("ZUODING_LEAN_REJECT " ++ n.label)
  for m in missing do
    match (fromJson? m.frame : Except String OpenSha.Frame) with
    | .ok _ => throw (IO.userError ("missing field accepted " ++ m.label))
    | .error _ => pure ()
  IO.println ("ZUODING_LEAN_LEDGER actual=" ++ toString cases.size ++ " negative=" ++ toString negatives.size ++
    " wire=" ++ toString wire.size ++ " missingRejected=" ++ toString missing.size)
