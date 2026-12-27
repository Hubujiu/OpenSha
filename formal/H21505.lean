namespace H21505

def collect (a b : Nat) (left : Bool) : Prop :=
  if left then a ≤ b else b ≤ a

theorem tied (n : Nat) (pick : Bool) : collect n n pick := by
  cases pick <;> simp [collect]

theorem uniqueLower (a b : Nat) (different : a ≠ b) :
    collect a b true ↔ ¬ collect a b false := by
  simp [collect]
  omega

def amend (won used eligible : Bool) := won && !used && eligible

theorem oneAmendment (won eligible : Bool) :
    amend won true eligible = false := by
  simp [amend]
end H21505
