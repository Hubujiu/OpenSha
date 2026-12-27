namespace H212576

theorem quota (taken total : Nat) (h : taken ≤ total) (canTake : taken < 5) :
    taken + 1 ≤ 5 ∧ taken + 1 ≤ total + 1 := by omega

theorem separateCounts (taken total : Nat) (cap : taken = 5) (h : taken ≤ total) :
    total ≥ 3 := by omega

theorem repay (total legal : Nat) (h : 3 ≤ total) (enough : 3 ≤ legal) :
    (if total ≥ 3 then min legal 3 else 0) = 3 := by
  simp [h, Nat.min_eq_right enough]

end H212576
