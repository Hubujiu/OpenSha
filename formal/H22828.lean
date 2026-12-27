namespace H22828

def record (s : List Nat) (c : Nat) := if c ∈ s then s else s ++ [c]

theorem repeated (s : List Nat) (c : Nat) (h : c ∈ s) : record s c = s := by
  simp [record, h]

theorem fresh (s : List Nat) (c : Nat) (h : c ∉ s) : (record s c).length = s.length + 1 := by
  simp [record, h]

def mayDamage (count owner target : Nat) := count = 4 ∧ owner ≠ target
theorem noSelf (n p : Nat) : ¬ mayDamage n p p := by simp [mayDamage]

end H22828
