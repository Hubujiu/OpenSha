import OpenSha.Ruleset.Replay

/-! Independent current-turn activation history receipt. The existing
    rule journal checker validates accepted choices, exact visible
    operations and activation callbacks. This checker also derives the
    host's activation-history receipts from those same observations.
    It does not certify arbitrary source hooks or identity Frame history. -/
namespace OpenSha.Ruleset.Activation
open Process

structure Record where
  stage : ActivationStage
  key : Key
  skill : String
  target : Nat
  turn : Nat
  source : Signal
  deriving Repr, DecidableEq, Lean.FromJson, Lean.ToJson

structure Step where
  stage : ActivationStage
  key : Key
  skill : String
  target : Nat
  turn : Nat
  source : Signal
  used : Bool
  deriving Repr, DecidableEq, Lean.FromJson, Lean.ToJson

def Step.toRecord (s : Step) : Record :=
  ⟨s.stage,s.key,s.skill,s.target,s.turn,s.source⟩

structure Frame where
  journalCount : Nat
  stepCount : Nat
  turn : Nat
  records : List Record
  deriving Repr, DecidableEq, Lean.FromJson, Lean.ToJson

structure Scan where
  current : Option View := none
  events : List Signal := []
  steps : List Step := []

def observe (s : Scan) : Observation → Option Scan
  | .begin v _ => some {s with current := some v}
  | .output v => some {s with current := some v}
  | .step (.automatic (.opened e _ _)) => some {s with events := e :: s.events}
  | .step (.automatic (.closed e)) =>
    if s.events.head? == some e then some {s with events := s.events.tail} else none
  | .step (.automatic (.execute k (.activationStage stage skill who))) => do
    let v ← s.current
    let e ← s.events.head?
    let target ← who.resolve v e k
    let used := v.marks.contains k
    if used != (stage != .log) then none else
      some {s with steps := s.steps ++ [⟨stage,k,skill,target,v.turn,e,used⟩]}
  | _ => some s

def scan (xs : List Observation) : Option Scan := xs.foldlM observe {}

def updateHistory (records : List Record) (step : Step) : Option (List Record) :=
  let r := step.toRecord
  let old := records.find? (fun x => x.key == r.key)
  match r.stage, old with
  | .log, none => some (records ++ [r])
  | .enter, some x =>
    if x.stage == .log && {x with stage := r.stage} == r then
      some (records.map fun y => if y.key == r.key then r else y) else none
  | .finish, some x =>
    if x.stage == .enter && {x with stage := r.stage} == r then
      some (records.map fun y => if y.key == r.key then r else y) else none
  | _, _ => none

def history (steps : List Step) (turn : Nat) : Option (List Record) :=
  (steps.filter fun x => x.turn == turn).foldlM updateHistory []

structure Bundle where
  pack : Pack
  seats : Nat
  cards : Nat
  journal : List Observation
  steps : List Step
  frames : List Frame
  deriving Lean.FromJson, Lean.ToJson

def frameOk (b : Bundle) (f : Frame) : Bool :=
  f.journalCount ≤ b.journal.length && f.stepCount ≤ b.steps.length &&
  match scan (b.journal.take f.journalCount) with
  | none => false
  | some s => s.steps == b.steps.take f.stepCount &&
      history s.steps f.turn == some f.records

def orderedFrames : List Frame → Bool
  | x :: y :: xs => x.journalCount ≤ y.journalCount && x.stepCount ≤ y.stepCount &&
    x.turn ≤ y.turn && orderedFrames (y :: xs)
  | _ => true

def check (b : Bundle) : Bool :=
  Replay.check ⟨b.pack,b.seats,b.cards,b.journal⟩ &&
  match scan b.journal with
  | none => false
  | some s => s.events.isEmpty && s.steps == b.steps &&
    orderedFrames b.frames && b.frames.all (frameOk b) &&
    (b.frames.getLast?.map fun f => f.journalCount == b.journal.length && f.stepCount == b.steps.length).getD false &&
    (b.steps.map Step.turn).all fun turn =>
      (history b.steps turn).map (fun hs => hs.all fun r => r.stage == .finish) |>.getD false

theorem log_unique (rs : List Record) (s : Step) (stage : s.stage = .log)
    {x : Record} (present : rs.find? (fun r => r.key == s.key) = some x) :
    updateHistory rs s = none := by
  simp [updateHistory,Step.toRecord,stage,present]

end OpenSha.Ruleset.Activation
