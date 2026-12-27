namespace H213511
def accrue (marks hit : Nat) := if marks = 0 then hit else marks
theorem initial (n : Nat) : accrue 0 n = n := rfl
theorem blocked (m n : Nat) (h : m ≠ 0) : accrue m n = m := by simp [accrue,h]
def settle (n : Nat) := if n = 0 then (0,0) else (1,n)
theorem drawOne (n : Nat) : settle (n+1) = (1,n+1) := by simp [settle]
end H213511
