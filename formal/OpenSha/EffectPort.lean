import OpenSha.EffectAuthority
import OpenSha.EffectStack

/-! Concrete instantiation of the stack with the installed policy book.
    The ticket distinguishes individual occurrences, even if their payloads
    compare equal. It is a trace label, never an authorization credential. -/
namespace OpenSha.EffectPort

open EffectStack EffectAuthority

structure Frame where
  ticket : Nat
  job : Job
  deriving Lean.FromJson, Lean.ToJson, Repr, DecidableEq

structure Input where
  context : Context
  pending : List Frame
  edits : List (Edit Frame)
  deriving Lean.FromJson, Lean.ToJson, Repr

structure Report where
  accepted : Bool
  pending : List Nat
  delivered : List Nat
  deriving Lean.ToJson, Repr, DecidableEq

def permit (ctx : Context) (f : Frame) : Bool := admit ctx f.job

def Valid (ctx : Context) (xs : List Frame) : Prop :=
  ∀ f ∈ xs, Authorized ctx f.job

def replay (ctx : Context) (start : List Frame) (ops : List (Edit Frame)) :
    Option (Result Frame) :=
  if start.all (permit ctx) then run (permit ctx) start ops else none

def check (input : Input) : Report :=
  match replay input.context input.pending input.edits with
  | none => ⟨false, input.pending.map Frame.ticket, []⟩
  | some r => ⟨true, r.pending.map Frame.ticket, r.delivered.map Frame.ticket⟩

variable {ctx : Context} {xs : List Frame} {ops : List (Edit Frame)} {r : Result Frame}

theorem valid_iff (ctx : Context) (xs : List Frame) :
    xs.all (permit ctx) = true ↔ Valid ctx xs := by
  simp only [List.all_eq_true, Valid, permit, admit_iff]

theorem replay_iff :
    replay ctx xs ops = some r ↔ Valid ctx xs ∧ run (permit ctx) xs ops = some r := by
  unfold replay
  rw [← valid_iff]
  cases xs.all (permit ctx) <;> simp

theorem all_authorized (ok : replay ctx xs ops = some r) :
    Valid ctx r.pending ∧ Valid ctx r.delivered ∧ Valid ctx (ops.flatMap issued) := by
  obtain ⟨init, h⟩ := replay_iff.mp ok
  have safe := run_preserves ((valid_iff _ _).mpr init) h
  exact ⟨(valid_iff _ _).mp safe.1, (valid_iff _ _).mp safe.2, (valid_iff _ _).mp (admitted_inputs h)⟩

/-- A job submitted then cancelled in the very next edit still needs a valid
    program, scope and addresses at the point of submission. -/
theorem reject_transient {f : Frame} (present : f ∈ ops.flatMap issued)
    (bad : ¬ Authorized ctx f.job) : replay ctx xs ops = none := by
  cases h : replay ctx xs ops with
  | none => rfl
  | some r => exact (bad ((all_authorized h).2.2 f present)).elim

theorem reject_invalid_snapshot (bad : ¬ Valid ctx xs) :
    replay ctx xs ops = none := by
  cases h : replay ctx xs ops with
  | none => rfl
  | some r => exact (bad (replay_iff.mp h).1).elim

theorem rollback (input : Input) (bad : (check input).accepted = false) :
    (check input).pending = input.pending.map Frame.ticket ∧
      (check input).delivered = [] := by
  unfold check at *
  cases h : replay input.context input.pending input.edits <;> simp [h] at *

theorem safe_prefix {left right : List (Edit Frame)}
    (ok : replay ctx xs (left ++ right) = some r) :
    ∃ mid, replay ctx xs left = some mid ∧ Valid ctx mid.pending ∧ Valid ctx mid.delivered := by
  obtain ⟨init,h⟩ := replay_iff.mp ok
  rw [run_append] at h
  cases t : run (permit ctx) xs left with
  | none => simp [t] at h
  | some mid =>
    have p := replay_iff.mpr ⟨init, t⟩
    have safe := all_authorized p
    exact ⟨mid, p, safe.1, safe.2.1⟩

/-- Rechecking a suspended stack has the same observable outcome as
    continuing the uninterrupted transaction, including late rejection. -/
theorem resume {left : List (Edit Frame)} {mid : Result Frame}
    (first : replay ctx xs left = some mid) (right : List (Edit Frame)) :
    replay ctx xs (left ++ right) = (do
      let final ← replay ctx mid.pending right
      return ⟨final.pending, mid.delivered ++ final.delivered⟩) := by
  obtain ⟨init,h⟩ := replay_iff.mp first
  have safe := (all_authorized first).1
  simp [replay, (valid_iff _ _).mpr init, (valid_iff _ _).mpr safe, run_append, h]

def occurrences (ticket : Nat) (xs : List Frame) :=
  xs.countP (·.ticket == ticket)

theorem ticket_bound (ok : replay ctx xs ops = some r) (ticket : Nat) :
    occurrences ticket r.delivered + occurrences ticket r.pending ≤
      occurrences ticket xs + occurrences ticket (ops.flatMap issued) := by
  have h := no_mint (fun f : Frame => f.ticket == ticket) (replay_iff.mp ok).2
  rw [List.countP_append, Nat.add_comm] at h
  exact h

theorem once (ok : replay ctx xs ops = some r) (ticket : Nat)
    (single : occurrences ticket xs + occurrences ticket (ops.flatMap issued) ≤ 1)
    (seen : 0 < occurrences ticket r.delivered) :
    occurrences ticket r.delivered = 1 ∧ occurrences ticket r.pending = 0 := by
  have h := ticket_bound ok ticket
  omega

end OpenSha.EffectPort
