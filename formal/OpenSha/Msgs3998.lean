namespace OpenSha.Msgs3998

def reserve (key : Nat) (old : List Nat) :=
  if key ∈ old then old else key :: old

theorem no_duplicate (k : Nat) (xs : List Nat) :
    reserve k (reserve k xs) = reserve k xs := by
  by_cases h : k ∈ xs <;> simp [reserve, h]

def ambush (outside matched agreed : Bool) (targets : List Nat) :=
  if outside && matched && agreed then [] else targets

theorem stop_all (ts : List Nat) : ambush true true true ts = [] := rfl
theorem decline (o m : Bool) (ts : List Nat) : ambush o m false ts = ts := by simp [ambush]

def refill (hand source : Nat) := min 5 source - hand
def payable (hand source paid : Nat) := source + 1 ≤ paid ∧ paid ≤ hand

theorem exclusive (h s n : Nat) (ok : payable h s n) : refill h s = 0 := by
  unfold payable at ok
  unfold refill
  omega
theorem draw_bound (h s : Nat) (less : h ≤ 5) : h + refill h s ≤ 5 := by
  unfold refill
  omega
theorem equal (n k : Nat) : refill n n = 0 ∧ ¬payable n n k := by
  unfold refill payable
  omega

end OpenSha.Msgs3998
