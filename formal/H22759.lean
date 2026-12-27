namespace H22759

theorem rescueTarget (hp : Int) (cap factions : Nat) (dying : hp ≤ 0)
    (alive : 0 < cap) (present : 0 < factions) :
    let goal : Int := ↑(min cap factions)
    hp + (goal - hp) = goal ∧ hp < goal ∧ goal ≤ cap := by
  dsimp
  omega

theorem tiedNoFlip (self other : Int) (tie : self = other) :
    ¬ other < self := by omega

theorem flipOnlyHighest (self a b : Int) :
    max a b < self ↔ a < self ∧ b < self := by omega

end H22759
