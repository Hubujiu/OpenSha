import OpenSha.Kernel
import OpenSha.Zuoding
open Lean OpenSha

structure StoredFanPair where
  branch : String
  before : OpenSha.Frame
  entry : OpenSha.Entry
  deriving FromJson

structure StoredFanNegative where
  label : String
  pair : StoredFanPair
  hold : Option Nat
  deriving FromJson

structure StoredFanMissing where
  label : String
  frame : Json
  deriving FromJson

def storedFanAudit (p : StoredFanPair) : Bool :=
  Kernel.accepts p.before p.entry && Zuoding.ledgerMatches p.before p.entry.next p.entry.action

def main (args : List String) : IO Unit := do
  let [path] := args | throw (IO.userError "expected real game ledger fixture")
  let json ← IO.ofExcept (Json.parse (← IO.FS.readFile path))
  let cases : Array StoredFanPair ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "cases")))
  let negatives : Array StoredFanNegative ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "negative")))
  let wire : Array OpenSha.Frame ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "wire")))
  let missing : Array StoredFanMissing ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "missing")))
  unless cases.size == 185 && negatives.size == 10 && wire.size == 2 && missing.size == 15 do
    throw (IO.userError "incomplete real witness set")
  unless (cases.any fun p => p.branch == "stored-fan/94" && p.entry.action.stamp == 173 &&
      (p.before.people[2]?).any (fun q => q.storage.contains 4 && q.equipment.contains 145 && q.equipment.contains 161) &&
      p.entry.next.transfers.any (fun m => m.id == 4 && m.src == 14 && m.dst == 2) &&
      p.entry.next.pilot.zhongQueued.any (fun z => z.form == "fan" && z.source == 2 && z.card == 4 && z.targets == [0])) &&
    (cases.any fun p => p.entry.next.pilot.zhongJournal.any (fun z => z.form == "fan" && z.card == 4 && z.target == some 0 && z.draw == 1)) do
       throw (IO.userError "missing actual stored Fan source or reward")
  for p in cases do
    unless storedFanAudit p do throw (IO.userError ("actual Zuoding witness failed seed=" ++ p.branch ++
      " stamp=" ++ toString p.entry.action.stamp ++ " kernel=" ++ toString (Kernel.accepts p.before p.entry) ++
      " damage=" ++ toString (Zuoding.damageOK p.before p.entry.next) ++
      " ledger=" ++ toString (Zuoding.ledgerMatches p.before p.entry.next p.entry.action)))
  for n in negatives do
    if n.hold.isSome && n.hold != some (Zuoding.holdCode n.pair.before n.pair.entry.next n.pair.entry.action) then
      throw (IO.userError ("wrong hold classification " ++ n.label))
    if Zuoding.ledgerMatches n.pair.before n.pair.entry.next n.pair.entry.action || Kernel.accepts n.pair.before n.pair.entry then throw (IO.userError ("Zuoding negative accepted " ++ n.label))
    IO.println ("STORED_FAN_LEAN_REJECT " ++ n.label)
  for m in missing do
    match (fromJson? m.frame : Except String OpenSha.Frame) with
    | .ok _ => throw (IO.userError ("missing field accepted " ++ m.label))
    | .error _ => pure ()
  IO.println ("STORED_FAN_LEAN_LEDGER actual=" ++ toString cases.size ++ " negative=" ++ toString negatives.size ++
    " wire=" ++ toString wire.size ++ " missingRejected=" ++ toString missing.size)
