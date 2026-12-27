namespace OpenSha.Msgs2889

def improve (level : Nat) := min 2 (level+1)
theorem bound (level : Nat) : improve level ≤ 2 := Nat.min_le_left _ _
theorem second : improve (improve 0) = 2 := rfl

def writer (owner candidate level gap nearest : Nat) :=
  if level = 2 then candidate = owner else candidate ≠ owner ∧ gap = nearest

theorem no_self (owner gap : Nat) : ¬writer owner owner 1 gap gap := by simp [writer]
theorem final_self (owner gap : Nat) : writer owner owner 2 gap 0 := by simp [writer]
theorem distant (o c gap n : Nat) (h : n < gap) : ¬writer o c 0 gap n := by
  simp [writer,Nat.ne_of_gt h]
end OpenSha.Msgs2889
