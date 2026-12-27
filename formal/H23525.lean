namespace H23525

def revealCount (suits : Nat) : Nat := suits - 1

theorem floor : revealCount 0 = 0 := rfl
theorem oneSuit : revealCount 1 = 0 := rfl
theorem upper (n : Nat) (h : n ≤ 4) : revealCount n ≤ 3 := by
  unfold revealCount
  omega

def blocks (active expected target viewer : Nat) (suits : List Nat) (suit : Nat) :=
  active = expected ∧ target = viewer ∧ suit ∈ suits

theorem otherUse (a b t v c : Nat) (s : List Nat) (h : a ≠ b) :
    ¬ blocks a b t v s c := fun b => h b.1

theorem otherSeat (a b t v c : Nat) (s : List Nat) (h : t ≠ v) :
    ¬ blocks a b t v s c := fun b => h b.2.1

theorem cleared (a b t v c : Nat) : ¬ blocks a b t v [] c := by
  simp [blocks]

end H23525
