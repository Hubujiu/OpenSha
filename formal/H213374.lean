namespace H213374

def limit (names : Nat) := max 1 (min names 3)

theorem bounded (n : Nat) : 1 ≤ limit n ∧ limit n ≤ 3 := by unfold limit; omega

theorem empty : limit 0 = 1 := by decide

theorem noLargeTrick (targets names : Nat) (many : 3 < targets) :
    ¬ targets ≤ limit names := by unfold limit; omega

end H213374
