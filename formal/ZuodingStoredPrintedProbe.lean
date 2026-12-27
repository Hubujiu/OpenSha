import OpenSha.Kernel
import OpenSha.Zuoding
open Lean OpenSha

structure StoredPair where
  branch : String
  before : OpenSha.Frame
  entry : OpenSha.Entry
  deriving FromJson

structure StoredNegative where
  label : String
  pair : StoredPair
  hold : Option Nat
  deriving FromJson

structure StoredMissing where
  label : String
  frame : Json
  deriving FromJson

def storedAudit (p : StoredPair) : Bool :=
  Kernel.accepts p.before p.entry && Zuoding.ledgerMatches p.before p.entry.next p.entry.action

def main (args : List String) : IO Unit := do
  let [path] := args | throw (IO.userError "expected real game ledger fixture")
  let json ← IO.ofExcept (Json.parse (← IO.FS.readFile path))
  let cases : Array StoredPair ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "cases")))
  let negatives : Array StoredNegative ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "negative")))
  let wire : Array OpenSha.Frame ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "wire")))
  let missing : Array StoredMissing ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "missing")))
  unless cases.size == 217 && negatives.size == 9 && wire.size == 2 && missing.size == 15 do
    throw (IO.userError "incomplete real witness set")
  unless (cases.any fun p => p.entry.action.stamp == 169 && p.entry.action.actor == 4 && p.entry.action.name == "" &&
      (p.before.people[4]?).any (fun person => person.storage.contains 143 && person.equipment.contains 161) &&
      p.entry.next.transfers.any (fun m => m.id == 143 && m.src == 22 && m.dst == 2 && !m.bottom) &&
      p.entry.next.pilot.zhongQueued.any (fun z => z.form == "printed" && z.card == 143 && z.source == 4 && z.targets == [4])) &&
      (cases.any fun p => p.entry.next.pilot.zhongJournal.any (fun z => z.form == "printed" && z.card == 143 && z.source == 4 && z.target == some 4 && z.draw == 1)) do
    throw (IO.userError "missing actual stored source or reward")
  for p in cases do
    unless storedAudit p do throw (IO.userError ("actual Zuoding witness failed seed=" ++ p.branch ++
      " stamp=" ++ toString p.entry.action.stamp ++ " kernel=" ++ toString (Kernel.accepts p.before p.entry) ++
      " damage=" ++ toString (Zuoding.damageOK p.before p.entry.next) ++
      " ledger=" ++ toString (Zuoding.ledgerMatches p.before p.entry.next p.entry.action)))
  for n in negatives do
    if n.hold.isSome && n.hold != some (Zuoding.holdCode n.pair.before n.pair.entry.next n.pair.entry.action) then
      throw (IO.userError ("wrong hold classification " ++ n.label))
    if Zuoding.ledgerMatches n.pair.before n.pair.entry.next n.pair.entry.action || Kernel.accepts n.pair.before n.pair.entry then throw (IO.userError ("Zuoding negative accepted " ++ n.label))
    IO.println ("STORED_PRINTED_LEAN_REJECT " ++ n.label)
  for m in missing do
    match (fromJson? m.frame : Except String OpenSha.Frame) with
    | .ok _ => throw (IO.userError ("missing field accepted " ++ m.label))
    | .error _ => pure ()
  IO.println ("STORED_PRINTED_LEAN_LEDGER actual=" ++ toString cases.size ++ " negative=" ++ toString negatives.size ++
    " wire=" ++ toString wire.size ++ " missingRejected=" ++ toString missing.size)
