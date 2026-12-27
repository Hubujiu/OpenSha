import Lean
open Lean
namespace WangJingWitness

structure Move where
  id : Nat
  src : Nat
  dst : Nat
  deriving FromJson, DecidableEq
structure Mark where
  target : Nat
  hp : Int
  turn : Nat
  deriving FromJson, DecidableEq
structure Delta where
  kind : Nat
  amount : Nat
  deriving FromJson
structure Row where
  kind : String
  ownerKey : String
  owner : Nat
  actor : Nat
  promptActor : Nat
  stamp : Nat
  rev : Nat
  nextRev : Nat
  turn : Nat
  nextTurn : Nat
  phase : String
  action : String
  name : String
  raw : String
  family : String
  hp : Int
  cap : Int
  livingHp : List Int
  target : Nat
  source : Nat
  card : Nat
  costs : List Nat
  beforeHand : List Nat
  beforeFlags : List String
  afterFlags : List String
  transfers : List Move
  beforeMarks : List Mark
  afterMarks : List Mark
  chosen : List Nat
  finalTarget : Nat
  resolving : List Nat
  originActor : Nat
  originCard : Nat
  originTarget : Nat
  cue : Nat
  drawCount : Nat
  targetHp : Int
  closeTurn : Nat
  closeActor : Nat
  closeBaseHp : Int
  closeCap : Int
  closeDeltas : List Delta
  deriving FromJson
structure Batch where
  positive : List Row
  negative : List Row
  knownSelfConsistent : List Row
  deriving FromJson

def hand (seat : Nat) := 3 + 4*seat
def oneCost (r : Row) :=
  r.costs == [r.card] && r.beforeHand.contains r.card &&
  r.family == "基本" && r.raw != r.name &&
  (r.transfers.filter fun x => x.id == r.card && x.src == hand r.owner && x.dst == 2).length == 1
def actorOK (r : Row) :=
  r.ownerKey == "msgs-13875-classic" && r.actor == r.promptActor &&
  r.stamp == r.rev && r.nextRev == r.rev+1
def currentBudget (r : Row) (key : String) :=
  !r.beforeFlags.contains key && (r.turn != r.nextTurn || r.afterFlags.contains key)
def drawn (r : Row) (n : Nat) :=
  r.drawCount == n &&
  (r.transfers.filter fun m => m.src == 0 && m.dst == hand r.owner).length == n
def marked (r : Row) := r.beforeMarks.any fun m => m.target == r.target
def costNames (r : Row) :=
  if r.kind == "slash" then
    r.name == "杀" && (decide (r.hp >= r.cap) || r.livingHp.any fun hp => decide (hp < r.hp))
  else (if r.kind == "dodge" then r.name == "闪" else r.name == "无懈可击") && decide (r.hp < r.cap)
def convertOK (r : Row) := r.actor == r.owner && (r.action == "play" || r.action == "respond") &&
  oneCost r && costNames r && currentBudget r ("wangjing/zujin/" ++ r.name) && r.cue == 1
def giftOK (r : Row) := r.actor == r.owner && r.phase == "prepare" && r.action == "choose" &&
  r.target != r.owner && !r.costs.isEmpty && decide r.costs.Nodup &&
  r.costs.all (fun id => r.beforeHand.contains id) &&
  (r.transfers.filter fun m => m.src == hand r.owner && m.dst == hand r.target).map Move.id == r.costs &&
  r.afterMarks == (r.beforeMarks.filter fun m => m.target != r.target) ++ [⟨r.target,r.targetHp,r.turn⟩] && r.cue == 1
def redirectOK (r : Row) := r.actor == r.owner && r.action == "choose" &&
  r.target != r.owner && r.source != r.owner && marked r &&
  r.chosen == [r.target] && ["杀","决斗"].contains r.name &&
  r.originActor == r.source && r.originCard == r.card && r.originTarget == r.target &&
  r.resolving.contains r.card && r.finalTarget == r.owner &&
  currentBudget r "wangjing/jiejian/redirect" && drawn r 1 && r.cue == 1
def hpStep (cap : Int) (hp : Int) (d : Delta) :=
  if d.kind == 0 || d.kind == 1 then hp - Int.ofNat d.amount
  else if d.kind == 2 then min cap (hp + Int.ofNat d.amount)
  else hp
def rewardOK (r : Row) :=
  match r.beforeMarks.find? (fun m => m.target == r.target) with
  | none => false
  | some m => r.closeActor == r.target && decide (r.closeTurn < r.nextTurn) &&
    decide (m.turn < r.closeTurn) && r.target != r.owner &&
    r.closeDeltas.all (fun d => decide (d.kind <= 2)) &&
    r.closeDeltas.foldl (hpStep r.closeCap) r.closeBaseHp == r.targetHp &&
    decide (r.targetHp > 0) &&
    !(r.afterMarks.contains m) &&
    (if r.kind == "reward" then decide (r.targetHp >= m.hp) && drawn r 2 && r.cue == 1
      else decide (r.targetHp < m.hp) && drawn r 0 && r.cue == 0)
def valid (r : Row) := actorOK r &&
  if ["slash","dodge","counter"].contains r.kind then convertOK r
  else if r.kind == "give" then giftOK r
  else if r.kind == "redirect" then redirectOK r
  else if r.kind == "reward" || r.kind == "noReward" then rewardOK r
  else false
end WangJingWitness

def main (args : List String) : IO Unit := do
  let some file := args[0]? | throw (IO.userError "usage: WangJingWitness trace.json")
  let s ← IO.FS.readFile (System.FilePath.mk file)
  let parsed : Except String WangJingWitness.Batch := (Json.parse s).bind (fun j => fromJson? j)
  let batch ←
    match parsed with
    | .ok x => pure x
    | .error e => throw (IO.userError e)
  for r in batch.positive do
    unless WangJingWitness.valid r do
      throw (IO.userError s!"positive rejected: {r.kind} rev={r.rev}")
  for r in batch.negative do
    if WangJingWitness.valid r then
      throw (IO.userError s!"negative accepted: {r.kind} rev={r.rev}")
  for r in batch.knownSelfConsistent do
    unless WangJingWitness.valid r do
      throw (IO.userError "expected local consistency counterexample changed")
  IO.println s!"Wang Jing independent local frame checks: {batch.positive.length} positive, {batch.negative.length} negative rejected; {batch.knownSelfConsistent.length} known self-consistent source forgery accepted (NOT acceptance)"
