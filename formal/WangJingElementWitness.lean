import Lean
open Lean
namespace WangJingElementWitness
structure Move where
  id : Nat
  src : Nat
  dst : Nat
  deriving FromJson, DecidableEq
structure Owned where
  id : Nat
  zone : Nat
  deriving FromJson, DecidableEq
structure Damage where
  actor : Nat
  source : Nat
  amount : Nat
  nature : String
  seq : Nat
  deriving FromJson
structure Row where
  seed : Nat
  offerRev : Nat
  ownerKey : String
  owner : Nat
  source : Nat
  original : Nat
  name : String
  card : Nat
  selected : List Nat
  resolving : List Nat
  marked : List Nat
  normalRange : Bool
  originRev : Nat
  originActor : Nat
  originStamp : Nat
  originCard : Nat
  originTarget : Nat
  originOwned : List Owned
  originPaid : List Move
  choiceActor : Nat
  choiceStamp : Nat
  choiceIndex : Nat
  accepted : Bool
  expectedTarget : Nat
  nature : String
  linkedBefore : List Nat
  damages : List Damage
  propagated : List Nat
  continuation : List Move
  redirectCues : Nat
  drawCount : Nat
  prefixSha : String
  resultSha : String
  deriving FromJson
structure Batch where
  positive : List Row
  negative : List Row
  missing : List Json
  deriving FromJson
def hand (s : Nat) := 3+4*s
def gear (s : Nat) := 4+4*s
def stored (s : Nat) := 6+4*s
def chainOK (r : Row) (first : Damage) (rest : List Damage) :=
  let others := r.linkedBefore.filter (· != first.actor)
  rest.map Damage.actor == r.propagated &&
  decide r.propagated.Nodup &&
  (if r.linkedBefore.contains first.actor && !others.isEmpty
    then !rest.isEmpty && rest.all (fun d => others.contains d.actor)
    else rest.isEmpty)
def valid (r : Row) : Bool :=
  r.ownerKey == "msgs-13875-classic" &&
  (r.name == "火杀" && r.nature == "fire" || r.name == "雷杀" && r.nature == "thunder") &&
  r.source != r.owner && r.original != r.owner && r.source != r.original &&
  r.marked.contains r.original && r.selected == [r.original] && r.resolving.contains r.card && r.normalRange &&
  r.originActor == r.source && r.originCard == r.card && r.originTarget == r.original &&
  r.originStamp+1 == r.originRev && decide (r.originRev <= r.offerRev) &&
  (match r.originPaid with
   | [m] => m.id == r.card && m.dst == 2 &&
     [hand r.source,gear r.source,stored r.source].contains m.src &&
     r.originOwned.contains ⟨m.id,m.src⟩
   | _ => false) &&
  r.choiceActor == r.owner && r.choiceStamp == r.offerRev &&
  (if r.accepted then r.choiceIndex == 0 && r.expectedTarget == r.owner && r.redirectCues == 1 && r.drawCount == 1
   else r.choiceIndex == 1 && r.expectedTarget == r.original && r.redirectCues == 0 && r.drawCount == 0) &&
  !(r.continuation.any fun m => m.id == r.card && decide (m.src >= 3)) &&
  r.damages.all (fun d => d.source == r.source && d.nature == r.nature && decide (d.amount > 0)) &&
  (match r.damages with
   | first::rest => first.actor == r.expectedTarget && chainOK r first rest
   | [] => false) &&
  r.prefixSha.length == 64 && r.resultSha.length == 64
end WangJingElementWitness

def main (args : List String) : IO Unit := do
  let some file := args[0]? | throw (IO.userError "missing elemental witness file")
  let raw ← IO.FS.readFile (System.FilePath.mk file)
  let decoded : Except String WangJingElementWitness.Batch := (Json.parse raw).bind (fun j => fromJson? j)
  let batch ← match decoded with
    | .ok x => pure x
    | .error e => throw (IO.userError e)
  for r in batch.positive do
    unless WangJingElementWitness.valid r do throw (IO.userError s!"actual elemental row rejected: {r.seed}/{r.name}/{r.accepted}")
  for r in batch.negative do
    if WangJingElementWitness.valid r then throw (IO.userError "mutated elemental row accepted")
  for j in batch.missing do
    match (fromJson? j : Except String WangJingElementWitness.Row) with
    | .ok _ => throw (IO.userError "missing required elemental field decoded")
    | .error _ => pure ()
  IO.println s!"Independent elemental typed witness: {batch.positive.length} positive, {batch.negative.length} negative rejected, {batch.missing.length} missing-field decode rejected"
