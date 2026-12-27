import OpenSha.Kernel

open Lean OpenSha

structure HuomoPair where
  seed : Nat
  before : OpenSha.Frame
  action : OpenSha.Command
  next : OpenSha.Frame
  deriving FromJson

structure HuomoNegative where
  label : String
  pair : HuomoPair
  deriving FromJson

structure HuomoMissing where
  label : String
  frame : Json
  deriving FromJson

def huomoAudit (p : HuomoPair) : Bool :=
  Huomo.ledgerMatches p.before p.next p.action &&
    (p.action.choice != 2658 || Huomo.deckMatches p.before p.next p.action) &&
    Kernel.accepts p.before ⟨p.action,p.next⟩

def main (args : List String) : IO Unit := do
  let [path] := args | throw (IO.userError "expected real game fixture")
  let json ← IO.ofExcept (Json.parse (← IO.FS.readFile path))
  let cases : Array HuomoPair ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "cases")))
  let negatives : Array HuomoNegative ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "negative")))
  let wire : Array OpenSha.Frame ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "wire")))
  let missing : Array HuomoMissing ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "missing")))
  unless cases.size > 0 && negatives.size == 7 && wire.size == 6 && missing.size == 54 do
    throw (IO.userError "incomplete witness set")
  for p in cases do
    unless huomoAudit p do throw (IO.userError ("actual active Huomo witness failed seed=" ++ toString p.seed ++
      " stamp=" ++ toString p.action.stamp ++ " ledger=" ++ toString (Huomo.ledgerMatches p.before p.next p.action) ++
      " deck=" ++ toString (Huomo.deckMatches p.before p.next p.action) ++
      " kernel=" ++ toString (Kernel.accepts p.before ⟨p.action,p.next⟩)))
  for n in negatives do
    if huomoAudit n.pair then throw (IO.userError ("negative accepted " ++ n.label))
    IO.println ("HUOMO_LEAN_REJECT " ++ n.label)
  for m in missing do
    match (fromJson? m.frame : Except String OpenSha.Frame) with
    | .ok _ => throw (IO.userError ("missing field accepted " ++ m.label))
    | .error _ => pure ()
  IO.println ("HUOMO_LEAN_ACTIVE actual=" ++ toString cases.size ++ " negatives=" ++ toString negatives.size ++
    " wire=" ++ toString wire.size ++ " missingRejected=" ++ toString missing.size)
