namespace H21189

def distance (base : Nat) := max 1 (base - 1)
theorem lower (base : Nat) : 1 ≤ distance base := by
  unfold distance
  omega

def danqi (hand hp : Nat) (liuBei awake : Bool) : Prop :=
  hp < hand ∧ liuBei = false ∧ awake = false

theorem once (hand hp : Nat) (liuBei : Bool) : ¬ danqi hand hp liuBei true := by
  simp [danqi]

theorem lordException (hand hp : Nat) : ¬ danqi hand hp true false := by
  simp [danqi]

end H21189
