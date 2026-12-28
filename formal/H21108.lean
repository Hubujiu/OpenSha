namespace H21108
def loot (left right : Nat) (available : Bool) := right < left ∧ available = true
theorem tied (a : Nat) (ready : Bool) : ¬ loot a a ready := by simp [loot]
theorem empty (a b : Nat) : ¬ loot a b false := by simp [loot]
theorem exclusive {a b : Nat} {ready : Bool} (h : loot a b ready) : ¬ loot b a ready := by
  unfold loot at *
  omega

def claim (user owner : Nat) (alive settled : Bool) (card : Nat) (resolving : List Nat) :=
  user ≠ owner ∧ alive = true ∧ settled = true ∧ card ∈ resolving
theorem own_raid (u c : Nat) (a b : Bool) (xs : List Nat) : ¬ claim u u a b c xs := by
  simp [claim]
theorem already_taken {c : Nat} {xs : List Nat} (taken : c ∉ xs) (u i : Nat) (a b : Bool) :
    ¬ claim u i a b c xs := by simp [claim,taken]
end H21108
