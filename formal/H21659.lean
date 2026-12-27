namespace H21659

def thanks (sameSource count : Nat) : Prop := sameSource = count ∧ 2 ≤ count
theorem single (n : Nat) : ¬ thanks n 1 := by simp [thanks]
theorem noSplit (n m : Nat) (h : n < m) : ¬ thanks n m := by
  unfold thanks
  omega

theorem perPoint (n : Nat) (h : n > 0) : n - 1 + 1 = n := by omega

end H21659
