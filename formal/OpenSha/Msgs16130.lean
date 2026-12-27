import Std
namespace OpenSha.Msgs16130
def charge (p cap : Nat) := min cap (p+1)
theorem bounded (p cap : Nat) : charge p cap ≤ cap := by unfold charge; omega
theorem full (cap : Nat) : charge cap cap = cap := by unfold charge; omega
def grow (p cap : Nat) := if p = cap then cap+1 else cap
theorem first : grow 0 0 = 1 := rfl
def spend (cost points : Nat) (targets : List Nat) :=
  0 < targets.length ∧ targets.length ≤ cost ∧ cost ≤ points ∧ targets.Nodup
theorem distinct {n p : Nat} {xs : List Nat} (h : spend n p xs) : xs.Nodup := h.2.2.2
theorem bounded_targets {n p : Nat} {xs : List Nat} (h : spend n p xs) : xs.length ≤ p :=
  Nat.le_trans h.2.1 h.2.2.1
def gifts (n : Nat) := [3,5,7].filter (· ≤ n)
theorem tiers : gifts 2 = [] ∧ gifts 3 = [3] ∧ gifts 5 = [3,5] ∧ gifts 7 = [3,5,7] := by decide
def aim (owner : Nat) (seen chosen : List Nat) := ∀ t ∈ chosen, t ≠ owner ∧ t ∈ seen
theorem only_seen {o : Nat} {s c : List Nat} (h : aim o s c) : c ⊆ s :=
  fun _ ht => (h _ ht).2
end OpenSha.Msgs16130
