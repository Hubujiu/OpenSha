import OpenSha.Kernel
import OpenSha.NativeLord
open Lean OpenSha

structure CertifiedLordPair where
  stage : String
  before : OpenSha.Frame
  after : OpenSha.Frame
  command : OpenSha.Command
  bv : LordView
  av : LordView
  events : List LordEvent
  deriving FromJson

def CertifiedLordPair.localProof (p : CertifiedLordPair) : NativeLord.Pair :=
  ⟨p.stage,p.before,p.after,p.command,p.bv,p.av,p.events⟩

structure CertifiedLordChain where
  name : String
  pairs : List CertifiedLordPair
  deriving FromJson
structure CertifiedLordNegative where
  label : String
  pair : CertifiedLordPair
  deriving FromJson
structure CorePair where
  before : OpenSha.Frame
  entry : OpenSha.Entry
  deriving FromJson
structure CoreNegative where
  label : String
  pair : CorePair
  deriving FromJson
structure LordMissing where
  label : String
  frame : Json
  deriving FromJson

def connected (ps : List CertifiedLordPair) : Bool :=
  ps.all (fun p => p.events == p.after.pilot.lordEvents && p.bv == NativeLord.projected p.before && p.av == NativeLord.projected p.after) &&
  (ps.zip (ps.drop 1)).all (fun (p,q) => p.after == q.before && p.av == q.bv)

def main (args : List String) : IO Unit := do
  let [path] := args | throw (IO.userError "expected actual native Lord core witness")
  let json ← IO.ofExcept (Json.parse (← IO.FS.readFile path))
  let chains : Array CertifiedLordChain ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "chains")))
  let negatives : Array CertifiedLordNegative ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "negative")))
  let core : Array CoreNegative ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "coreNegative")))
  let wire : Array OpenSha.Frame ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "wire")))
  let missing : Array LordMissing ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "missing")))
  let cross : List CertifiedLordPair ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "cross")))
  let crossOrder : List CertifiedLordPair ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "crossOrder")))
  unless chains.size == 6 && negatives.size == 59 && core.size == 4 && wire.size == 7 && missing.size == 48 do
    throw (IO.userError "incomplete actual native Lord core evidence")
  let mut count := 0
  for chain in chains do
    let expected := match chain.name with
      | "nonspade" => ["activate","choose","nonspade"]
      | "spade" => ["activate","choose","spade","reward"]
      | "reject" => ["activate","choose","pass-more","pass-last"]
      | "nextPayer" => ["activate","choose","pass-more","spade","reward"]
      | "menuDecline" => ["activate","menu-decline"]
      | "immediate" => ["activate","choose","nonspade-immediate"]
      | _ => []
    unless !expected.isEmpty && chain.pairs.map (·.stage) == expected && connected chain.pairs do throw (IO.userError "wrong actual Lord chain")
    for p in chain.pairs do
      count := count+1
      unless NativeLord.pairOK p.localProof && NativeLord.ledger p.before p.after p.command &&
        Kernel.accepts p.before ⟨p.command,p.after⟩ do throw (IO.userError ("actual core Lord pair rejected " ++ p.stage ++ " stamp=" ++ toString p.command.stamp))
  unless count == 21 do throw (IO.userError "missing actual positive core Lord pair")
  for n in negatives do
    let p := n.pair
    if NativeLord.pairOK p.localProof || Kernel.accepts p.before ⟨p.command,p.after⟩ then
      throw (IO.userError ("forged local or core Lord pair accepted " ++ n.label))
    IO.println ("LORD_MAIN_LEAN_REJECT " ++ n.label)
  for n in core do
    if Kernel.accepts n.pair.before n.pair.entry then throw (IO.userError ("forged core accepted " ++ n.label))
    IO.println ("LORD_MAIN_CORE_REJECT " ++ n.label)
  let chainOK (ps : List CertifiedLordPair) := connected ps && ps.all (fun p => NativeLord.pairOK p.localProof && NativeLord.ledger p.before p.after p.command && Kernel.accepts p.before ⟨p.command,p.after⟩)
  if chainOK cross || chainOK crossOrder then throw (IO.userError "forged cross-revision request accepted")
  for m in missing do
    match (fromJson? m.frame : Except String OpenSha.Frame) with
    | .ok _ => throw (IO.userError ("missing Lord field accepted " ++ m.label))
    | .error _ => pure ()
  IO.println s!"LORD_MAIN_LEAN actual={count} negative={negatives.size} core={core.size} crossRejected=2 wire={wire.size} missingRejected={missing.size}"
