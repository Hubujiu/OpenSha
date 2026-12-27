import Lean
open Lean
namespace WangJingTrickWitness
structure Move where
  id : Nat
  src : Nat
  dst : Nat
  deriving FromJson, DecidableEq
structure Owned where
  id : Nat
  zone : Nat
  deriving FromJson, DecidableEq
structure Row where
  seed : Nat
  offerRev : Nat
  owner : Nat
  ownerKey : String
  source : Nat
  original : Nat
  name : String
  card : Nat
  originRev : Nat
  originActor : Nat
  originStamp : Nat
  originTarget : Nat
  originCard : Nat
  originAction : String
  originOwned : List Owned
  originPaid : List Move
  marked : List Nat
  chosen : List Nat
  resolving : List Nat
  normalDistance : Nat
  ownerHasArea : Bool
  choiceActor : Nat
  choiceStamp : Nat
  choiceIndex : Nat
  accepted : Bool
  cue : Nat
  drawCount : Nat
  operationActor : Nat
  operationTarget : Nat
  operationObtain : Bool
  operation : Move
  operationOwned : List Owned
  operationTransfers : List Move
  continuation : List Move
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
def delay (s : Nat) := 5+4*s
def stored (s : Nat) := 6+4*s
def valid (r : Row) : Bool :=
  r.ownerKey == "msgs-13875-classic" &&
  ["过河拆桥","顺手牵羊"].contains r.name &&
  r.source != r.owner && r.original != r.owner &&
  r.source != r.original && r.marked.contains r.original &&
  r.chosen == [r.original] && r.resolving.contains r.card &&
  r.ownerHasArea && (r.name != "顺手牵羊" || decide (r.normalDistance <= 1)) &&
  r.originAction == "play" && r.originActor == r.source && r.originTarget == r.original &&
  r.originCard == r.card && r.originStamp+1 == r.originRev && decide (r.originRev <= r.offerRev) &&
  (match r.originPaid with
    | [m] => m.id == r.card && m.dst == 2 &&
      [hand r.source,gear r.source,stored r.source].contains m.src &&
      r.originOwned.contains ⟨m.id,m.src⟩
    | _ => false) &&
  r.choiceActor == r.owner && r.choiceStamp == r.offerRev &&
  (if r.accepted then r.choiceIndex == 0 && r.cue == 1 && r.drawCount == 1 && r.operationTarget == r.owner
   else r.choiceIndex == 1 && r.cue == 0 && r.drawCount == 0 && r.operationTarget == r.original) &&
  r.operationActor == r.source && r.operationObtain == (r.name == "顺手牵羊") &&
  [hand r.operationTarget,gear r.operationTarget,delay r.operationTarget].contains r.operation.src &&
  r.operation.dst == (if r.operationObtain then hand r.source else 1) &&
  r.operationOwned.contains ⟨r.operation.id,r.operation.src⟩ &&
  (r.operationTransfers.filter fun m => m == r.operation).length == 1 &&
  !(r.continuation.any fun m => m.id == r.card && decide (m.src >= 3)) &&
  r.prefixSha.length == 64 && r.resultSha.length == 64
end WangJingTrickWitness

def main (args : List String) : IO Unit := do
  let some file := args[0]? | throw (IO.userError "missing trick witness file")
  let raw ← IO.FS.readFile (System.FilePath.mk file)
  let decoded : Except String WangJingTrickWitness.Batch := (Json.parse raw).bind (fun j => fromJson? j)
  let batch ← match decoded with
    | .ok x => pure x
    | .error e => throw (IO.userError e)
  for r in batch.positive do
    unless WangJingTrickWitness.valid r do throw (IO.userError s!"actual trick rejected: {r.seed}/{r.name}/{r.accepted}")
  for r in batch.negative do
    if WangJingTrickWitness.valid r then throw (IO.userError "mutated trick accepted")
  for j in batch.missing do
    match (fromJson? j : Except String WangJingTrickWitness.Row) with
    | .ok _ => throw (IO.userError "missing required trick field decoded")
    | .error _ => pure ()
  IO.println s!"Independent ordinary trick typed witness: {batch.positive.length} positive, {batch.negative.length} negative rejected, {batch.missing.length} missing-field decode rejected"
