import OpenSha.Pilot
import OpenSha.ClaimReplay
import OpenSha.PhaseCostReplay
import OpenSha.CollectionReplay
import OpenSha.SequenceReplay
import OpenSha.DecisionReplay
import OpenSha.OfferReplay
import OpenSha.ProgressReplay

namespace OpenSha.SiblingHistory

/-- The non-kernel checks of Main.validate, including their opening and EOF rules. -/
def checks (s : Frame) (es : List Entry) :=
  SelectionSet.check s es && DamageLedger.check s es && Claim.check s es &&
  PhaseCost.check s es && Collection.check s es && Sequence.check s es &&
  Decision.check s es && s.pilot == {} && PilotReplay.check s es &&
  Offer.check s es && Field.check s es && Gift.check s es && Reaction.check s es &&
  Reserve.check s es && Progress.check s es

/-- The six accumulators not already carried by the last authenticated frame.
    Branches inherit the cursor before the choice and never share its successor. -/
structure Cursor where
  frame : Frame
  credit : Nat := 0
  intercept : Option Intercept.Pending := none
  challenge : Option Challenge.Pending := none
  action : Option ActionProgram.Pending := none
  gear : Option PilotReplay.EquipmentQueue := none
  tickets : PilotReplay.Tickets := []

def start (initial : Frame) : Option Cursor :=
  if SelectionSet.check initial [] && DamageLedger.check initial [] && Claim.check initial [] &&
     PhaseCost.check initial [] && Collection.check initial [] && Sequence.check initial [] &&
     Decision.check initial [] && initial.pilot == {} && initial.pilot.strike?.isNone &&
     initial.pilot.silenced.isEmpty && initial.pilot.silenceTarget?.isNone
  then some { frame := initial } else none

/-- Extract the single transition from gearWalk, preserving the distinction
    between rejection (none) and an empty equipment queue (some none). -/
private def gearNext (s : Frame) (e : Entry) (active : Option PilotReplay.EquipmentQueue) :
    Option (Option PilotReplay.EquipmentQueue) :=
  let selected := if s.pilot.tag == "muster" then
    (PilotReplay.vacancies s)[e.action.choice]?.map (PilotReplay.gearStart s) else none
  if selected.isSome && active.isSome then none else
    match active.orElse (fun _ => selected) with
    | none => some none
    | some q => PilotReplay.gearStep s e.next q

private def edge (c : Cursor) (e : Entry) :=
  let s := c.frame
  let t := e.next
  let a := e.action
  SelectionSet.history s e && SelectionSet.checkStep s t a && DamageLedger.valid s t &&
  Claim.step s e && PhaseCost.step s e && Collection.step s e && Sequence.step s e &&
  Decision.step s e && Gift.Active.accepts s t a && Gift.Recovery.accepts s t a &&
  PilotReplay.closingStep s e && Progress.Payment.accepts s t a &&
  PilotReplay.strikeStep s e && PilotReplay.commandStep s e && PilotReplay.raidStep s e &&
  PilotReplay.allocationStep s e c.tickets && Transfer.accepts s t a &&
  Offer.step s t a && Field.step s t a && Gift.step s t a && Reaction.step s t a &&
  Reserve.step s t a && Progress.step s t a

/-- A legal transition may stop inside a payment. Only a caller treating a
    frame as the end of the transcript should also require finish. -/
def step (c : Cursor) (e : Entry) : Option Cursor :=
  if edge c e then do
    let credit ← Claim.creditStep c.credit c.frame e.next
    let intercept ← Intercept.step c.frame e c.intercept
    let challenge ← Challenge.step c.frame e c.challenge
    let action ← ActionProgram.step c.frame e c.action
    let gear ← gearNext c.frame e c.gear
    return ⟨e.next, credit, intercept, challenge, action, gear, PilotReplay.issue c.frame e c.tickets⟩
  else none

/-- Original replay algorithms resumed at their respective cursor positions. -/
def remaining (c : Cursor) (es : List Entry) :=
  let s := c.frame
  SelectionSet.walk s es && DamageLedger.walk s es && Claim.walk s es &&
  Claim.credits c.credit s es && PhaseCost.walk s es && Collection.walk s es &&
  Sequence.walk s es && Decision.walk s es && Intercept.walk s c.intercept es &&
  Challenge.walk s c.challenge es && ActionProgram.walk s c.action es &&
  PilotReplay.gearWalk s c.gear es && Gift.Active.check s es && PilotReplay.walk s c.tickets es &&
  Offer.check s es && Field.check s es && Gift.check s es && Reaction.check s es &&
  Reserve.check s es && Progress.check s es

def finish (c : Cursor) := remaining c []

private theorem any_if {α : Type} (b : Bool) (x : Option α) (p : α → Bool) :
    (if b then x else none).any p = (b && x.any p) := by cases b <;> rfl

private theorem any_bind {α β : Type} (x : Option α) (f : α → Option β) (p : β → Bool) :
    (x >>= f).any p = x.any (fun y => (f y).any p) := by cases x <;> rfl

private theorem gear_next (s : Frame) (q : Option PilotReplay.EquipmentQueue)
    (e : Entry) (es : List Entry) :
    (gearNext s e q).any (fun r => PilotReplay.gearWalk e.next r es) =
      PilotReplay.gearWalk s q (e :: es) := by
  rw [PilotReplay.gearWalk,gearNext]
  generalize (if s.pilot.tag == "muster" then
    (PilotReplay.vacancies s)[e.action.choice]?.map (PilotReplay.gearStart s) else none) = selected
  split
  · rfl
  cases q.orElse (fun _ => selected) with
  | none => rfl
  | some queue =>
    dsimp only
    cases PilotReplay.gearStep s e.next queue <;> rfl

theorem step_frame {c d : Cursor} {e : Entry} (ok : step c e = some d) :
    d.frame = e.next := by
  unfold step at ok
  split at ok
  · simp only [Option.bind_eq_bind,Option.bind_eq_some,Option.pure_def,Option.some.injEq] at ok
    obtain ⟨_,_,_,_,_,_,_,_,_,_,rfl⟩ := ok
    rfl
  · contradiction

theorem start_exact (s : Frame) (es : List Entry) :
    (start s).any (fun c => remaining c es) = checks s es := by
  simp only [start,any_if,Option.any_some,remaining,checks,SelectionSet.check,DamageLedger.check,
    Claim.check,PhaseCost.check,Collection.check,Sequence.check,Decision.check,PilotReplay.check,
    SelectionSet.walk,DamageLedger.walk,Claim.walk,Claim.credits,PhaseCost.walk,Collection.walk,
    Sequence.walk,Decision.walk,Bool.and_true]
  ac_rfl

theorem step_exact (c : Cursor) (e : Entry) (es : List Entry) :
    (step c e).any (fun d => remaining d es) = remaining c (e :: es) := by
  simp only [step,any_if,any_bind,Option.pure_def,Option.any_some,remaining]
  rw [Claim.credits,Intercept.walk,Challenge.walk,ActionProgram.walk,← gear_next]
  cases Claim.creditStep c.credit c.frame e.next <;>
    simp only [Option.any_none,Option.any_some,Bool.false_and,Bool.and_false]
  cases Intercept.step c.frame e c.intercept <;>
    simp only [Option.any_none,Option.any_some,Bool.false_and,Bool.and_false]
  cases Challenge.step c.frame e c.challenge <;>
    simp only [Option.any_none,Option.any_some,Bool.false_and,Bool.and_false]
  cases ActionProgram.step c.frame e c.action <;>
    simp only [Option.any_none,Option.any_some,Bool.false_and,Bool.and_false]
  cases gearNext c.frame e c.gear <;>
    simp only [Option.any_none,Option.any_some,Bool.false_and,Bool.and_false]
  simp only [edge,SelectionSet.walk,DamageLedger.walk,Claim.walk,PhaseCost.walk,
    Collection.walk,Sequence.walk,Decision.walk,Gift.Active.check,PilotReplay.walk,
    Offer.check,Field.check,Gift.check,Reaction.check,Reserve.check,Progress.check]
  ac_rfl

theorem fold_exact (c : Cursor) (before after : List Entry) :
    (before.foldlM step c).any (fun d => remaining d after) =
      remaining c (before ++ after) := by
  induction before generalizing c with
  | nil => rfl
  | cons e es ih => simp only [List.foldlM_cons,any_bind,ih,List.cons_append,step_exact]

/-- A single authenticated prefix can be reused for every possible continuation.
    Only the very last frame is subject to the EOF conditions of the original walks. -/
theorem shared_prefix (s : Frame) (before after : List Entry) :
    (start s >>= before.foldlM step).any (fun c => remaining c after) =
      checks s (before ++ after) := by
  simp only [any_bind,fold_exact,start_exact]

theorem finish_exact (s : Frame) (es : List Entry) :
    (start s >>= es.foldlM step).any finish = checks s es := by
  simpa only [finish,List.append_nil] using shared_prefix s es []

theorem rejected_edge {s : Frame} {before : List Entry} {c : Cursor} {e : Entry}
    (cached : (start s >>= before.foldlM step) = some c) (bad : step c e = none)
    (after : List Entry) : checks s (before ++ e :: after) = false := by
  rw [← shared_prefix,cached,Option.any_some,← step_exact,bad]
  rfl

end OpenSha.SiblingHistory
