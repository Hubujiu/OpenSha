namespace H213875

theorem tiedLowest (hp cap low : Nat) (hurt : hp < cap) (tie : hp = low) :
    ¬ (hp ≥ cap ∨ hp > low) := by omega

theorem overlapping (hp cap low : Nat) (hurt : hp < cap) (higher : hp > low) :
    (hp ≥ cap ∨ hp > low) ∧ hp < cap := by omega

theorem noLossReward (saved hp : Nat) (h : hp ≥ saved) :
    (if hp ≥ saved then 2 else 0) = 2 := by simp [h]

end H213875
