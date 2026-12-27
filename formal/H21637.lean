namespace H21637

def rank (raw marks : Nat) (accept : Bool) :=
  if raw < marks ∧ accept then raw + marks else raw

theorem equality (n : Nat) (b : Bool) : rank n n b = n := by simp [rank]
theorem declined (r m : Nat) : rank r m false = r := by simp [rank]

def nextMarks (m a b : Nat) := if a ≤ b then m + 1 else m
theorem tie (m n : Nat) : nextMarks m n n = m + 1 := by simp [nextMarks]
theorem seventh (a b : Nat) (h : a ≤ b) : nextMarks 6 a b = 7 := by simp [nextMarks, h]

end H21637
