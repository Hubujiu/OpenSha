import OpenSha.Kernel
import OpenSha.Zuoding
open Lean OpenSha

structure QixiPair where
  branch : String
  before : OpenSha.Frame
  entry : OpenSha.Entry
  deriving FromJson

structure QixiNegative where
  label : String
  pair : QixiPair
  hold : Option Nat
  deriving FromJson

structure QixiMissing where
  label : String
  frame : Json
  deriving FromJson

def qixiAudit (p : QixiPair) : Bool :=
  Kernel.accepts p.before p.entry && Zuoding.ledgerMatches p.before p.entry.next p.entry.action

def main (args : List String) : IO Unit := do
  let [path] := args | throw (IO.userError "expected real game ledger fixture")
  let json ← IO.ofExcept (Json.parse (← IO.FS.readFile path))
  let cases : Array QixiPair ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "cases")))
  let negatives : Array QixiNegative ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "negative")))
  let wire : Array OpenSha.Frame ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "wire")))
  let missing : Array QixiMissing ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "missing")))
  unless cases.size == 232 && negatives.size == 20 && wire.size == 5 && missing.size == 42 do
    throw (IO.userError "incomplete real witness set")
  unless (cases.any fun p => p.branch == "decline" && p.entry.action.stamp == 64 && p.entry.next.pilot.zhongQueued.any (fun z => z.form == "qixi" && z.card == 140 && z.source == 1 && z.targets == [2])) &&
      (cases.any fun p => p.entry.next.pilot.zhongJournal.any (fun z => z.form == "qixi" && z.card == 140 && z.source == 1 && z.target == some 2 && z.draw == 1)) then
    throw (IO.userError "missing real equipped source or reward")
  for p in cases do
    unless qixiAudit p do throw (IO.userError ("actual Zuoding witness failed seed=" ++ p.branch ++
      " stamp=" ++ toString p.entry.action.stamp ++ " kernel=" ++ toString (Kernel.accepts p.before p.entry) ++
      " damage=" ++ toString (Zuoding.damageOK p.before p.entry.next) ++
      " ledger=" ++ toString (Zuoding.ledgerMatches p.before p.entry.next p.entry.action)))
  for n in negatives do
    if n.hold.isSome && n.hold != some (Zuoding.holdCode n.pair.before n.pair.entry.next n.pair.entry.action) then
      throw (IO.userError ("wrong hold classification " ++ n.label))
    if Zuoding.ledgerMatches n.pair.before n.pair.entry.next n.pair.entry.action || Kernel.accepts n.pair.before n.pair.entry then throw (IO.userError ("Zuoding negative accepted " ++ n.label))
    IO.println ("QIXI_LEAN_REJECT " ++ n.label)
  for m in missing do
    match (fromJson? m.frame : Except String OpenSha.Frame) with
    | .ok _ => throw (IO.userError ("missing field accepted " ++ m.label))
    | .error _ => pure ()
  IO.println ("QIXI_LEAN_LEDGER actual=" ++ toString cases.size ++ " negative=" ++ toString negatives.size ++
    " wire=" ++ toString wire.size ++ " missingRejected=" ++ toString missing.size)
