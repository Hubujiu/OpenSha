import Lean
open Lean
namespace WangJingChainWitness
structure Move where
  id : Nat
  src : Nat
  dst : Nat
  deriving FromJson, DecidableEq
structure Link where
  actor : Nat
  active : Bool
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
  alive : List Nat
  originRev : Nat
  originActor : Nat
  originStamp : Nat
  originCard : Nat
  originTarget : Nat
  originOwned : List Nat
  originPaid : List Move
  choiceActor : Nat
  choiceStamp : Nat
  choiceIndex : Nat
  accepted : Bool
  target : Nat
  visibleOptions : List Nat
  linkedBefore : List Bool
  linkedAfter : List Bool
  links : List Link
  damageCount : Nat
  continuation : List Move
  cues : Nat
  drawCount : Nat
  prefixSha : String
  resultSha : String
  deriving FromJson
structure Control where
  seed : Nat
  kind : String
  source : Nat
  card : Nat
  selection : List Nat
  payment : Move
  before : List Bool
  after : List Bool
  links : List Link
  cues : Nat
  recastCount : Nat
  drawCount : Nat
  deriving FromJson
structure Batch where
  positive : List Row
  negative : List Row
  missing : List Json
  controls : List Control
  controlNegative : List Control
  deriving FromJson
def hand (s : Nat) := 3+4*s
def stateAt (xs : List Bool) (i : Nat) : Bool := (xs[i]?).getD false
def toggles (before after : List Bool) (targets : List Nat) (links : List Link) : Bool :=
  before.length == 5 && after.length == 5 && decide targets.Nodup &&
  targets.all (fun t => decide (t < 5)) &&
  links.length == targets.length && decide (links.map Link.actor).Nodup &&
  links.all (fun l => targets.contains l.actor && l.active == !stateAt before l.actor) &&
  (List.range 5).all (fun i => stateAt after i == (if targets.contains i then !stateAt before i else stateAt before i))
def valid (r : Row) : Bool :=
  r.ownerKey == "msgs-13875-classic" && r.name == "铁索连环" &&
  r.source != r.owner && r.original != r.owner && r.source != r.original &&
  [r.owner,r.source,r.original].all (fun t => decide (t < 5) && r.alive.contains t) &&
  r.marked.contains r.original && r.selected == [r.original] && r.resolving.contains r.card &&
  r.originActor == r.source && r.originCard == r.card && r.originTarget == r.original &&
  r.originStamp+1 == r.originRev && decide (r.originRev <= r.offerRev) && r.originOwned.contains r.card &&
  (match r.originPaid with
   | [m] => m.id == r.card && m.src == hand r.source && m.dst == 2
   | _ => false) &&
  r.choiceActor == r.owner && r.choiceStamp == r.offerRev &&
  r.visibleOptions == (List.range 5).map (fun i => if i == r.owner then 2 else 0) &&
  (if r.accepted then r.choiceIndex == 0 && r.target == r.owner && r.cues == 1 && r.drawCount == 1
   else r.choiceIndex == 1 && r.target == r.original && r.cues == 0 && r.drawCount == 0) &&
  !(r.continuation.any fun m => m.id == r.card && decide (m.src >= 3)) &&
  r.damageCount == 0 && toggles r.linkedBefore r.linkedAfter [r.target] r.links &&
  r.prefixSha.length == 64 && r.resultSha.length == 64
def validControl (r : Control) : Bool :=
  decide (r.source < 5) && r.payment.id == r.card && r.payment.src == hand r.source && r.cues == 0 &&
  (if r.kind == "multi" then r.payment.dst == 2 && r.selection.length == 2 && r.recastCount == 0 && r.drawCount == 0 &&
    toggles r.before r.after r.selection r.links
   else r.kind == "recast" && r.payment.dst == 1 && r.selection.isEmpty && r.recastCount == 1 && r.drawCount == 1 &&
    toggles r.before r.after [] r.links)
end WangJingChainWitness

def main (args : List String) : IO Unit := do
  let some file := args[0]? | throw (IO.userError "missing chain witness file")
  let raw ← IO.FS.readFile (System.FilePath.mk file)
  let decoded : Except String WangJingChainWitness.Batch := (Json.parse raw).bind (fun j => fromJson? j)
  let batch ← match decoded with
    | .ok x => pure x
    | .error e => throw (IO.userError e)
  for r in batch.positive do
    unless WangJingChainWitness.valid r do throw (IO.userError s!"actual chain row rejected: {r.seed}/{r.accepted}")
  for r in batch.negative do
    if WangJingChainWitness.valid r then throw (IO.userError "mutated chain row accepted")
  for j in batch.missing do
    match (fromJson? j : Except String WangJingChainWitness.Row) with
    | .ok _ => throw (IO.userError "missing required chain field decoded")
    | .error _ => pure ()
  for r in batch.controls do
    unless WangJingChainWitness.validControl r do throw (IO.userError s!"actual chain control rejected: {r.seed}/{r.kind}")
  for r in batch.controlNegative do
    if WangJingChainWitness.validControl r then throw (IO.userError "mutated chain control accepted")
  IO.println s!"Independent chain typed witness: {batch.positive.length} positive, {batch.negative.length} negative rejected, {batch.missing.length} missing-field decode rejected; {batch.controls.length} actual controls, {batch.controlNegative.length} mutated controls rejected"
