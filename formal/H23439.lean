namespace H23439

def give (owner target gap : Nat) (accept : Bool) : Prop :=
  accept = true ∧ gap ≤ 1 ∧ owner ≠ target

theorem selfDrawOnly (seat : Nat) : ¬ give seat seat 0 true := by
  simp [give]

theorem declined (a b d : Nat) : ¬ give a b d false := by
  simp [give]

theorem near (a b d : Nat) (h : give a b d true) : d ≤ 1 := h.2.1

end H23439
