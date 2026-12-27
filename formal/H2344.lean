namespace H2344

theorem blackJudgement (damage : Nat) (h : 0 < damage) :
    damage - 1 + 1 = damage := by omega

theorem prevented (damage : Nat) (h : 0 < damage) :
    damage - 1 = 0 ↔ damage = 1 := by omega

theorem rescueCapped (cap damage : Nat) :
    min (cap + 2) (damage + 4) ≤ cap + 2 := by omega

end H2344
