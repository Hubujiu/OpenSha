import OpenSha.Kernel
import OpenSha.NativeBlade
open Lean OpenSha

structure CertifiedBladePair where
  stage : String
  before : OpenSha.Frame
  after : OpenSha.Frame
  command : OpenSha.Command
  bv : BladeView
  av : BladeView
  events : List BladeEvent
  deriving FromJson

def CertifiedBladePair.localProof (p : CertifiedBladePair) : NativeBlade.Pair :=
  ⟨p.stage,p.before,p.after,p.command,p.bv,p.av,p.events⟩

structure CertifiedBladeChain where
  declining : Bool
  nonspade : Bool
  pairs : List CertifiedBladePair
  deriving FromJson

structure CertifiedBladeNegative where
  label : String
  pair : CertifiedBladePair
  deriving FromJson

structure BladeMissing where
  label : String
  frame : Json
  deriving FromJson

def main (args : List String) : IO Unit := do
  let [path] := args | throw (IO.userError "expected actual native Blade core wire")
  let json ← IO.ofExcept (Json.parse (← IO.FS.readFile path))
  let chains : Array CertifiedBladeChain ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "chains")))
  let negatives : Array CertifiedBladeNegative ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "negative")))
  let wire : Array OpenSha.Frame ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "wire")))
  let missing : Array BladeMissing ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "missing")))
  let cross : List CertifiedBladePair ← IO.ofExcept (fromJson? (← IO.ofExcept (json.getObjVal? "cross")))
  unless chains.size == 3 && negatives.size == 28 && wire.size == 6 && missing.size == 41 do
    throw (IO.userError "incomplete certified active Blade inputs")
  let mut count := 0
  for chain in chains do
    let stages := chain.pairs.map (·.stage)
    unless stages == (if chain.declining then ["direct","evade","menu","decline"] else if chain.nonspade then ["direct","evade","menu","nonspade"] else ["direct","evade","menu","launch","reward"]) do
      throw (IO.userError "wrong actual canonical Blade chain")
    unless (chain.pairs.zip (chain.pairs.drop 1)).all (fun (p,q) => p.after == q.before && p.av == q.bv) do
      throw (IO.userError "actual core Blade chain disconnected")
    for p in chain.pairs do
      count := count+1
      unless p.bv == NativeBlade.projection p.before && p.av == NativeBlade.projection p.after &&
        p.events == p.after.pilot.bladeEvents && NativeBlade.pairOK p.localProof &&
        NativeBlade.ledger p.before p.after p.command &&
        Kernel.accepts p.before ⟨p.command,p.after⟩ do throw (IO.userError ("actual core Blade pair rejected " ++ p.stage ++ " stamp=" ++ toString p.command.stamp))
  unless count == 13 do throw (IO.userError "missing positive core Blade pair")
  for n in negatives do
    let p := n.pair
    if NativeBlade.pairOK p.localProof || Kernel.accepts p.before ⟨p.command,p.after⟩ then
      throw (IO.userError ("forged core Blade pair accepted " ++ n.label))
    IO.println ("BLADE_MAIN_LEAN_REJECT " ++ n.label)
  if (cross.zip (cross.drop 1)).all (fun (p,q) => p.after == q.before && p.av == q.bv) then
    throw (IO.userError "forged cross-revision context accepted")
  for m in missing do
    match (fromJson? m.frame : Except String OpenSha.Frame) with
    | .ok _ => throw (IO.userError ("missing native Blade field accepted " ++ m.label))
    | .error _ => pure ()
  IO.println s!"BLADE_MAIN_LEAN actual={count} negative={negatives.size} crossRejected=1 wire={wire.size} missingRejected={missing.size}"
