import OpenSha.Conversions
import Lean.Data.Json

namespace OpenSha.Status

structure Flags where
  linked : Bool
  faceDown : Bool
  shield : Nat
  deriving Lean.FromJson, Lean.ToJson, DecidableEq, Repr

structure Change where
  kind : Nat
  value : Nat
  deriving Lean.FromJson, Lean.ToJson, DecidableEq, Repr

def cleared : Flags := ⟨false,false,0⟩

/-- Status effects of the identity pack. Chain requires an authorized chain face
in processing. Propagation consumes a link for fire or thunder. The generic
fixture's free flip command is not an identity card. -/
def step (rs : List Conversions.Receipt) (active : List Nat) (s : Flags) (m : Change) : Option Flags :=
  let v := m.value
  if m.kind = 0 ∧ v ∈ active ∧ Conversions.recognizes rs v "铁索连环" = true then some {s with linked := !s.linked}
  else if m.kind = 1 ∧ s.linked = true ∧ (v = 1 ∨ v = 2) then some {s with linked := false}
  else if m.kind = 2 ∧ s.faceDown = true ∧ v = 0 then some {s with faceDown := false}
  else if m.kind = 3 ∧ 0 < v ∧ v ≤ s.shield then some {s with shield := s.shield - v}
  else if m.kind = 4 ∧ v = 0 then some {s with faceDown := !s.faceDown}
  else if m.kind = 5 ∧ v = 0 then some {s with faceDown := !s.faceDown}
  else if m.kind = 6 ∧ v = 0 then some {s with faceDown := false, linked := false}
  else if m.kind = 7 then some {s with faceDown := !s.faceDown}
  else if m.kind = 8 then some {s with faceDown := !s.faceDown}
  else if m.kind = 9 then some {s with faceDown := !s.faceDown}
  else none

def run (rs : List Conversions.Receipt) (active : List Nat) : Flags → List Change → Option Flags
  | s, [] => some s
  | s, m :: ms => (step rs active s m).bind (fun t => run rs active t ms)

def final (life : Nat) (s : Flags) : Flags := if life = 2 then cleared else s

theorem chain_iff (rs : List Conversions.Receipt) (s t : Flags) (cards : List Nat) (id : Nat) :
    step rs cards s ⟨0,id⟩ = some t ↔ id ∈ cards ∧ Conversions.recognizes rs id "铁索连环" = true ∧
    t = {s with linked := !s.linked} := by
  simp [step, and_assoc] <;> exact fun _ _ => eq_comm

theorem elemental_iff (rs : List Conversions.Receipt) (s t : Flags) (cards : List Nat) (nature : Nat) :
    step rs cards s ⟨1,nature⟩ = some t ↔ s.linked = true ∧ (nature = 1 ∨ nature = 2) ∧
    t = {s with linked := false} := by
  simp [step,and_assoc] <;> exact fun _ _ => eq_comm

theorem no_normal_spread (rs : List Conversions.Receipt) (s : Flags) (cards : List Nat) :
    step rs cards s ⟨1,0⟩ = none := by simp [step]

theorem no_second_release {rs : List Conversions.Receipt} {s t : Flags} {cards : List Nat} {a : Nat}
    (h : step rs cards s ⟨1,a⟩ = some t) (b : Nat) : step rs cards t ⟨1,b⟩ = none := by
  have eq := ((elemental_iff _ _ _ _ _).mp h).2.2
  simp [step,eq]

theorem shield_nonincreasing {rs : List Conversions.Receipt} {s t : Flags} {cards : List Nat} {ms : List Change}
    (ok : run rs cards s ms = some t) : t.shield ≤ s.shield := by
  induction ms generalizing s with
  | nil => simp [run] at ok; subst t; omega
  | cons m ms ih =>
    rw [run] at ok
    cases h : step rs cards s m with
    | none => simp [h] at ok
    | some u =>
      have sub := ih (s:=u) (by simpa [h] using ok)
      have one : u.shield ≤ s.shield := by
        unfold step at h
        dsimp only at h
        repeat' first | contradiction | split at h | (injection h; subst u; simp)
      exact Nat.le_trans sub one

end OpenSha.Status
