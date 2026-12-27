namespace H23521

inductive Plan where
  | raid | draw
  deriving DecidableEq

def outcome (attack defense : Plan) : Option Plan :=
  if attack = defense then none else some attack

theorem countered (plan : Plan) : outcome plan plan = none := by simp [outcome]
theorem success (a b : Plan) (h : a ≠ b) : outcome a b = some a := by simp [outcome, h]

def muted (turn now : Nat) (locked : Bool) := turn = now ∧ locked = false
theorem lockedSurvives (t k : Nat) : ¬ muted t k true := by simp [muted]
theorem expires (t k : Nat) (h : t ≠ k) (b : Bool) : ¬ muted t k b := fun m => h m.1
theorem distanceFloor (base : Nat) : 1 ≤ max 1 (base - 1) := Nat.le_max_left _ _

end H23521
