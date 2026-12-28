import OpenSha.Kernel
import OpenSha.Zuoding
open Lean OpenSha

structure NativePair where
  branch : String
  before : OpenSha.Frame
  entry : OpenSha.Entry
  deriving FromJson

structure NativeNegative where
  label : String
  pair : NativePair
  hold : Option Nat
  deriving FromJson

structure NativeMissing where
  label : String
  frame : Json
  deriving FromJson

def nativeAudit (p : NativePair) : Bool :=
  Kernel.accepts p.before p.entry && Zuoding.ledgerMatches p.before p.entry.next p.entry.action

def main (args : List String) : IO Unit := do
  let [path] := args | throw (IO.userError "expected real game ledger fixture")
  let json ← IO.ofExcept (Json.parse (← IO.FS.readFile path))
  let cases : Array NativePair ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "cases")))
  let negatives : Array NativeNegative ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "negative")))
  let wire : Array OpenSha.Frame ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "wire")))
  let missing : Array NativeMissing ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "missing")))
  unless cases.size == 1448 && negatives.size == 23 && wire.size == 4 && missing.size == 30 do
    throw (IO.userError "incomplete real witness set")
  unless (cases.any fun p => p.branch == "fan/12" && p.entry.action.stamp == 80 &&
      p.entry.next.pilot.zhongQueued.any (fun z => z.form == "fan" && z.source == 2 && z.card == 6 && z.targets == [0])) &&
    (cases.any fun p => p.branch == "fan/12" && p.entry.next.pilot.zhongJournal.any (fun z => z.form == "fan" && z.card == 6 && z.target == some 0 && z.draw == 1)) &&
    (cases.any fun p => p.branch == "stored/1" && p.entry.action.stamp == 92 &&
      p.entry.next.pilot.zhongQueued.any (fun z => z.form == "qixi" && z.source == 1 && z.card == 92 && z.targets == [0])) &&
    (cases.any fun p => p.branch == "stored/1" && p.entry.next.pilot.zhongJournal.any (fun z => z.form == "qixi" && z.card == 92 && z.target == some 0 && z.draw == 1)) do
       throw (IO.userError "missing actual Fan/stored Qixi source or reward")
  for p in cases do
    unless nativeAudit p do throw (IO.userError ("actual Zuoding witness failed seed=" ++ p.branch ++
      " stamp=" ++ toString p.entry.action.stamp ++ " kernel=" ++ toString (Kernel.accepts p.before p.entry) ++
      " damage=" ++ toString (Zuoding.damageOK p.before p.entry.next) ++
      " ledger=" ++ toString (Zuoding.ledgerMatches p.before p.entry.next p.entry.action)))
  for n in negatives do
    if n.hold.isSome && n.hold != some (Zuoding.holdCode n.pair.before n.pair.entry.next n.pair.entry.action) then
      throw (IO.userError ("wrong hold classification " ++ n.label))
    if Zuoding.ledgerMatches n.pair.before n.pair.entry.next n.pair.entry.action || Kernel.accepts n.pair.before n.pair.entry then throw (IO.userError ("Zuoding negative accepted " ++ n.label))
    IO.println ("NATIVE_SOURCE_LEAN_REJECT " ++ n.label)
  for m in missing do
    match (fromJson? m.frame : Except String OpenSha.Frame) with
    | .ok _ => throw (IO.userError ("missing field accepted " ++ m.label))
    | .error _ => pure ()
  IO.println ("NATIVE_SOURCE_LEAN_LEDGER actual=" ++ toString cases.size ++ " negative=" ++ toString negatives.size ++
    " wire=" ++ toString wire.size ++ " missingRejected=" ++ toString missing.size)
