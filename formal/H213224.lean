namespace H213224
def eligible (targets : Nat) (same slash : Bool) :=
  (targets = 1 ∧ same = false) ∨ (1 < targets ∧ slash = false)
theorem markedSingle (slash : Bool) : ¬ eligible 1 true slash := by simp [eligible]
theorem multipleSlash (n : Nat) (same : Bool) : ¬ eligible (n+2) same true := by
  simp [eligible]
theorem multipleOther (n : Nat) (same : Bool) : eligible (n+2) same false := by
  right
  exact ⟨by omega,rfl⟩
def retaliate (hp : Nat) := hp > 3
theorem boundary : ¬ retaliate 3 ∧ retaliate 4 := by unfold retaliate; decide
end H213224
