import OpenSha.Status
import OpenSha.AtomicCommands

/- A fixed actor and pre-bound card evidence for one immediate sequence.
   Installed skill eligibility and reply selection are checked by the
   program-specific replay. This layer cannot grant either privilege. -/
namespace OpenSha.AtomicStatus

open Status

inductive Action where
  | chain | release | faceUp | absorb | turnOver | overlapCost | restoreStatus
  | turnTarget | turnOnFailure | penalizeSuit | shield
  deriving Repr, DecidableEq, Lean.FromJson

structure Request where
  action : Action
  value : Nat
  deriving Repr, DecidableEq, Lean.FromJson

structure Scope where
  life : Array AtomicCommands.Life
  seat : Nat
  cards : Nat
  active : List Nat
  discarded : List Nat
  receipts : List Conversions.Receipt
  deriving Repr, Lean.FromJson

def code : Action → Nat
  | .chain => 0
  | .release => 1
  | .faceUp => 2
  | .absorb => 3
  | .turnOver => 4
  | .overlapCost => 5
  | .restoreStatus => 6
  | .turnTarget => 7
  | .turnOnFailure => 8
  | .penalizeSuit => 9
  | .shield => 10

def edit (r : Request) : Change := ⟨code r.action,r.value⟩

theorem distinct_codes (a b : Action) (h : code a = code b) : a = b := by
  cases a <;> cases b <;> first | rfl | contradiction

def Evidence (w : Scope) (s : Flags) (r : Request) : Prop :=
  match r.action with
  | .chain => r.value < w.cards ∧ r.value ∈ w.active ∧
      Conversions.recognizes w.receipts r.value "铁索连环" = true
  | .release => s.linked = true ∧ (r.value = 1 ∨ r.value = 2)
  | .faceUp => s.faceDown = true ∧ r.value = 0
  | .absorb => 0 < r.value ∧ r.value ≤ s.shield
  | .turnOver | .overlapCost | .restoreStatus => r.value = 0
  | .turnTarget => r.value < w.life.size ∧ r.value ≠ w.seat
  | .turnOnFailure => r.value < w.cards ∧ r.value ∈ w.active
  | .penalizeSuit => r.value < w.cards ∧ r.value ∈ w.discarded
  | .shield => r.value = 1 ∧ s.shield < 9007199254740991

instance (w : Scope) (s : Flags) (r : Request) : Decidable (Evidence w s r) := by
  unfold Evidence
  cases r.action <;> infer_instance

def Allowed (w : Scope) (s : Flags) (r : Request) : Prop :=
  w.seat < w.life.size ∧ w.life[w.seat]? ≠ some .dead ∧ Evidence w s r

instance (w : Scope) (s : Flags) (r : Request) : Decidable (Allowed w s r) := by
  unfold Allowed
  infer_instance

def update (s : Flags) (r : Request) : Flags :=
  match r.action with
  | .chain => {s with linked := !s.linked}
  | .release => {s with linked := false}
  | .faceUp => {s with faceDown := false}
  | .absorb => {s with shield := s.shield - r.value}
  | .turnOver | .overlapCost | .turnTarget | .turnOnFailure | .penalizeSuit =>
      {s with faceDown := !s.faceDown}
  | .restoreStatus => {s with faceDown := false,linked := false}
  | .shield => {s with shield := s.shield + 1}

def submit (w : Scope) (s : Flags) (r : Request) : Option Flags :=
  if Allowed w s r then some (update s r) else none

theorem submit_iff (w : Scope) (s t : Flags) (r : Request) :
    submit w s r = some t ↔ Allowed w s r ∧ t = update s r := by
  unfold submit
  split <;> simp_all [eq_comm]

theorem step_refines {w : Scope} {s t : Flags} {r : Request} (h : submit w s r = some t) :
    stepGranted w.receipts w.active s (edit r) = some t := by
  obtain ⟨⟨_,_,ok⟩,rfl⟩ := (submit_iff ..).mp h
  rcases r with ⟨action,value⟩
  cases action <;> simp only [Evidence] at ok <;>
    simp_all [stepGranted,step,edit,code,update]

theorem release_once {w : Scope} {s t : Flags} {a : Nat}
    (h : submit w s ⟨.release,a⟩ = some t) (v : Nat) :
    submit w t ⟨.release,v⟩ = none := by
  obtain ⟨_,rfl⟩ := (submit_iff ..).mp h
  simp [submit,Allowed,Evidence,update]

theorem expired (w : Scope) (s : Flags) (r : Request) (h : w.life[w.seat]? = some .dead) :
    submit w s r = none := by simp [submit,Allowed,h]

theorem paid_source {w : Scope} {s t : Flags} {id : Nat}
    (h : submit w s ⟨.penalizeSuit,id⟩ = some t) : id ∈ w.discarded :=
  ((submit_iff ..).mp h).1.2.2.2

theorem judgment_source {w : Scope} {s t : Flags} {id : Nat}
    (h : submit w s ⟨.turnOnFailure,id⟩ = some t) : id ∈ w.active :=
  ((submit_iff ..).mp h).1.2.2.2

def notices (s t : Flags) : List (String × Int) :=
  (if s.faceDown ≠ t.faceDown then [("flip",if t.faceDown then 1 else 0)] else []) ++
  (if s.linked ≠ t.linked then [("link",if t.linked then 1 else 0)] else []) ++
  (if s.shield ≠ t.shield then [("shield",(t.shield : Int) - s.shield)] else [])

theorem restore_order (shield : Nat) :
    notices ⟨true,true,shield⟩ (update ⟨true,true,shield⟩ ⟨.restoreStatus,0⟩) =
      [("flip",0),("link",0)] := by simp [notices,update]

structure Trace where
  status : Flags
  accepted : List Bool
  edits : List Change
  events : List (String × Int)
  deriving Repr, Lean.ToJson

def replay (w : Scope) : Flags → List Request → Trace
  | s,[] => ⟨s,[],[],[]⟩
  | s,r::rs =>
    match submit w s r with
    | none =>
      let tail := replay w s rs
      {tail with accepted := false :: tail.accepted}
    | some t =>
      let tail := replay w t rs
      ⟨tail.status,true::tail.accepted,edit r::tail.edits,notices s t ++ tail.events⟩

theorem rejected_no_effect {w : Scope} {s : Flags} {r : Request} (bad : ¬Allowed w s r)
    (rs : List Request) :
    replay w s (r::rs) = {replay w s rs with accepted := false :: (replay w s rs).accepted} := by
  simp [replay,submit,bad]

theorem replay_refines (w : Scope) (s : Flags) (rs : List Request) :
    runGranted w.receipts w.active s (replay w s rs).edits = some (replay w s rs).status := by
  induction rs generalizing s with
  | nil => rfl
  | cons r rs ih =>
    cases h : submit w s r with
    | none => simpa [replay,h] using ih s
    | some t => simpa [replay,h,runGranted,step_refines h] using ih t

def spent (m : Change) := if m.kind = 3 then m.value else 0
def granted (m : Change) := if m.kind = 10 then 1 else 0

theorem balance_step {w : Scope} {s t : Flags} {r : Request} (h : submit w s r = some t) :
    t.shield + spent (edit r) = s.shield + granted (edit r) := by
  obtain ⟨⟨_,_,ok⟩,rfl⟩ := (submit_iff ..).mp h
  rcases r with ⟨action,value⟩
  cases action <;> simp [Evidence] at ok <;> simp [spent,granted,edit,code,update]
  omega

theorem shield_balance (w : Scope) (s : Flags) (rs : List Request) :
    (replay w s rs).status.shield + ((replay w s rs).edits.map spent).sum =
      s.shield + ((replay w s rs).edits.map granted).sum := by
  induction rs generalizing s with
  | nil => rfl
  | cons r rs ih =>
    cases h : submit w s r with
    | none => simpa [replay,h] using ih s
    | some t =>
      have one := balance_step h
      have more := ih t
      simp only [replay,h,List.map_cons,List.sum_cons]
      omega

end OpenSha.AtomicStatus
