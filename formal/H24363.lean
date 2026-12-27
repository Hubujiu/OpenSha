namespace H24363
def penalty (n : Nat) : Nat × Nat := if n ≤ 1 then (0,1) else (2,0)
theorem low : penalty 1 = (0,1) := rfl
theorem enough (n : Nat) : penalty (n+2) = (2,0) := by
  unfold penalty
  split <;> simp_all
def canPrevent (spent : Bool) (hp amount : Nat) := spent = false ∧ 0 < hp ∧ hp ≤ amount
theorem once (n m : Nat) : ¬ canPrevent true n m := by simp [canPrevent]
theorem nonlethal (n m : Nat) (h : m < n) : ¬ canPrevent false n m := by
  intro allowed
  exact Nat.not_le_of_gt h allowed.2.2
end H24363
