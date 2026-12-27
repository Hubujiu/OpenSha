import Std

namespace H4Batch2b

-- The ceiling only applies to an increase; the existing rule expression
-- min 5 owner - target gives a different discard result above five.
def settled (owner target : Nat) : Nat :=
  if owner < target then owner else max target (min 5 owner)

theorem discard_exact (owner target : Nat) (h : owner < target) :
    settled owner target = owner := by simp [settled,h]

theorem increase_bounded (owner target : Nat) (h : target ≤ owner)
    (increases : target < settled owner target) :
    settled owner target ≤ 5 ∧ settled owner target ≤ owner := by
  simp only [settled, if_neg (Nat.not_lt.mpr h)] at *
  omega

theorem no_discard_below_owner (owner target : Nat) (h : target ≤ owner) :
    target ≤ settled owner target := by
  simp only [settled, if_neg (Nat.not_lt.mpr h)]
  omega

def equipmentCost (losses : Nat) : Nat := 3 - min 3 losses

theorem equipment_cost_bound (losses : Nat) : equipmentCost losses ≤ 3 := by
  simp [equipmentCost]

theorem equipment_cost_zero (losses : Nat) (h : 3 ≤ losses) :
    equipmentCost losses = 0 := by simp [equipmentCost, Nat.min_eq_left h]

theorem equipment_cost_monotone (a b : Nat) (h : a ≤ b) :
    equipmentCost b ≤ equipmentCost a := by
  simp only [equipmentCost]
  omega

end H4Batch2b
