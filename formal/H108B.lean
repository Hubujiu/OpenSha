namespace H108B

def giveBack (hp available : Nat) := min hp available
theorem giftBound (hp n : Nat) : giveBack hp n ≤ n := Nat.min_le_right _ _
theorem giftExact (hp n : Nat) (h : hp ≤ n) : giveBack hp n = hp := Nat.min_eq_left h

def canTrap (physical single replay : Bool) (hp count : Nat) : Bool :=
  physical && single && !replay && decide (count < hp)
theorem noEcho (p s : Bool) (hp n : Nat) : canTrap p s true hp n = false := by
  simp [canTrap]
theorem full (hp : Nat) : canTrap true true false hp hp = false := by
  simp [canTrap]
theorem fifo (first : Nat) (rest : List Nat) (extra : Nat) :
    ((first :: rest) ++ [extra]).head? = some first := rfl

def slash (base red : Nat) : Nat :=
  if red = 3 then base + 1 else if red = 2 then base - 1 else base
theorem redThree (base : Nat) : slash base 3 = base + 1 := rfl
theorem redTwo (base : Nat) : slash base 2 = base - 1 := rfl
theorem low (base red : Nat) (h : red ≤ 1) : slash base red = base := by
  have a : red ≠ 3 := by omega
  have b : red ≠ 2 := by omega
  simp [slash, a, b]
end H108B
