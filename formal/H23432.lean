namespace H23432

def grow (hp cap : Nat) := min (cap + 1) (hp + 1)

theorem gainEvenAtCap (cap : Nat) : grow cap cap = cap + 1 := by
  simp [grow]

theorem unchangedWounds (hp cap : Nat) (h : hp ≤ cap) :
    cap + 1 - grow hp cap = cap - hp := by
  unfold grow
  omega

theorem fillOnly (hand cap : Nat) : hand + (cap - hand) = max hand cap := by omega

theorem tiedMinimum (hp : Nat) : ¬ hp < hp := by omega

end H23432
