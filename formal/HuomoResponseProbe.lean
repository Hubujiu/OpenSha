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
  unless cases.size >= 47 && negatives.size == 35 && wire.size == 6 && missing.size == 54 do
    throw (IO.userError "incomplete witness set")
  for p in cases do
    unless huomoAudit p do throw (IO.userError ("actual Huomo witness failed seed=" ++ toString p.seed ++
      " stamp=" ++ toString p.action.stamp ++ " ledger=" ++ toString (Huomo.ledgerMatches p.before p.next p.action) ++
      " deck=" ++ toString (Huomo.deckMatches p.before p.next p.action) ++
      " kernel=" ++ toString (Kernel.accepts p.before ⟨p.action,p.next⟩)))
  unless cases.any (fun p => p.seed == 29 && p.action.stamp == 18 &&
      (p.next.pilot.zhongChecked.head?).any (fun w => w.token == 17 && Zuoding.delayedOK p.before p.next p.action w)) do
    throw (IO.userError "actual fixed delayed source was not proved")
  unless cases.any (fun p => p.seed == 30 && p.action.stamp == 247 && Zuoding.deadQuiescent p.before p.next && Zuoding.holdCode p.before p.next p.action == 0) do
    throw (IO.userError "actual fixed dead-hero entry was not proved")
  for n in negatives do
    if n.label.startsWith "zuoding-dead-" && (Zuoding.deadQuiescent n.pair.before n.pair.next || Zuoding.holdCode n.pair.before n.pair.next n.pair.action != 1) then
      throw (IO.userError ("wrong dead scope hold " ++ n.label))
    if n.label.startsWith "zuoding-delay-" && Zuoding.holdCode n.pair.before n.pair.next n.pair.action == 0 then
      throw (IO.userError ("delayed negative did not hold " ++ n.label))
    if huomoAudit n.pair then throw (IO.userError ("negative accepted " ++ n.label))
    IO.println ("HUOMO_LEAN_REJECT " ++ n.label)
  for m in missing do
    match (fromJson? m.frame : Except String OpenSha.Frame) with
    | .ok _ => throw (IO.userError ("missing field accepted " ++ m.label))
    | .error _ => pure ()
  IO.println ("HUOMO_LEAN_RESPONSE actual=" ++ toString cases.size ++ " negatives=" ++ toString negatives.size ++
    " wire=" ++ toString wire.size ++ " missingRejected=" ++ toString missing.size)
