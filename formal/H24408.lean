namespace H24408

def accepts (rank : Nat) := rank ≤ 8

theorem boundary : accepts 8 ∧ ¬ accepts 9 := by unfold accepts; decide

def gain (n : Nat) (eligible : Bool) := if eligible && n < 3 then n + 1 else n

theorem capped (n : Nat) (h : n ≤ 3) (ok : Bool) : gain n ok ≤ 3 := by
  unfold gain
  split
  · simp_all; omega
  · exact h

theorem fourth : gain 3 true = 3 := rfl

end H24408
