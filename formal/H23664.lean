namespace H23664

def injury (a b : Nat) := decide (a > b)

theorem tie (a : Nat) : injury a a = false := by simp [injury]
theorem oneDirection (a b : Nat) (h : injury a b = true) : injury b a = false := by
  simp [injury] at *
  omega

end H23664
