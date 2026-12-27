namespace H2328

theorem monoExclusive (black total : Nat) (nonempty : 0 < total)
    (allBlack : black = total) : black ≠ 0 := by omega

theorem shangjianBound (lost hp : Nat) :
    (if lost ≤ hp then lost else 0) ≤ hp := by split <;> omega

theorem excessNoDraw (lost hp : Nat) (h : lost > hp) :
    (if lost ≤ hp then lost else 0) = 0 := by split <;> omega

end H2328
