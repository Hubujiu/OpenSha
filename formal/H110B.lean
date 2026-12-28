namespace H110B

def horse (d : Nat) := max 1 (d - 1)
theorem floorOne (d : Nat) : 1 ≤ horse d := Nat.le_max_left _ _
theorem adjacent (d : Nat) (h : d ≤ 2) : horse d = 1 := by unfold horse; omega

def ambush (heart : Bool) (damage : Nat) :=
  if heart then (damage, 0) else (0, 1)
theorem noDouble (h : Bool) (n : Nat) :
    (ambush h n).1 = 0 ∨ (ambush h n).2 = 0 := by cases h <;> simp [ambush]

def counted (mode : Nat) := if mode = 1 ∨ mode = 2 then 1 else 0
def exempt (attacks mode : Nat) := attacks - counted mode
theorem forced (n : Nat) : exempt n 3 = n := rfl
theorem rollback (n m : Nat) : exempt (n + counted m) m = n := by simp [exempt]

def takeOwn (own other : Nat) := decide (own ≤ other)
theorem tie (n : Nat) : takeOwn n n = true := by simp [takeOwn]
theorem win (m n : Nat) (h : m > n) : takeOwn m n = false := by
  simp [takeOwn, show ¬ m ≤ n by omega]
end H110B
