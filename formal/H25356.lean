namespace H25356

def cycle (n : Nat) (paid : Bool) := if n < 2 ∧ paid then n+1 else n

theorem phase_limit (n : Nat) (bound : n ≤ 2) (paid : Bool) :
    cycle n paid ≤ 2 ∧ (cycle n paid > n ↔ n < 2 ∧ paid = true) := by
  unfold cycle
  split <;> simp_all <;> omega

theorem gift (n : Nat) (bound : n ≤ 2) (positive : n > 0) :
    3*n = 3 ∨ 3*n = 6 := by omega

def recover (hp cap amount : Nat) := min (hp + amount) cap

theorem limited (hp cap amount : Nat) (h : hp ≤ cap) :
    recover hp cap amount - hp = min amount (cap - hp) := by
  unfold recover
  omega

end H25356
