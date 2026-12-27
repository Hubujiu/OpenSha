-- Local obligations for the 魍 stage-1 trial. No shared kernel modification.
namespace H1Wang

def bolt (owner speaker target phase cursor : Nat) (accept live : Bool) :=
  if owner = speaker ∧ owner ≠ target ∧ phase = cursor ∧ accept ∧ live then 1 else 0

theorem thunder_exact (o s t n m : Nat) (a l : Bool) :
    bolt o s t n m a l = 1 ↔ o = s ∧ o ≠ t ∧ n = m ∧ a ∧ l := by simp [bolt]
theorem declined (o s t n m : Nat) (l : Bool) : bolt o s t n m false l = 0 := by simp [bolt]
theorem self (o s n m : Nat) (a l : Bool) : bolt o s o n m a l = 0 := by simp [bolt]
theorem stale (o s t n m : Nat) (a l : Bool) (h : n ≠ m) : bolt o s t n m a l = 0 := by simp [bolt,h]

def penalty (dead : Bool) (trace event : Option Nat) (owner hand gear : Nat) :=
  match trace with
  | none => 0
  | some source => if dead ∧ source ≠ owner ∧ event = some source then hand + gear else 0

theorem no_source (d : Bool) (e : Option Nat) (o h g : Nat) :
    penalty d none e o h g = 0 := rfl
theorem no_death (s : Nat) (e : Option Nat) (o h g : Nat) :
    penalty false (some s) e o h g = 0 := by simp [penalty]
theorem wrong_credit (s : Nat) (e : Option Nat) (o h g : Nat) (p : e ≠ some s) :
    penalty true (some s) e o h g = 0 := by simp [penalty,p]
theorem exact_loss (s o h g : Nat) (p : s ≠ o) :
    penalty true (some s) (some s) o h g = h + g := by simp [penalty,p]

end H1Wang
