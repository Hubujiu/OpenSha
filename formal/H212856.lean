namespace H212856

def strike (targets left right owner victim recipient : Nat) : Prop :=
  targets = 1 ∧ left > right ∧ recipient ≠ owner ∧ recipient ≠ victim

theorem tieOrLoss (n a b p q r : Nat) (h : a ≤ b) : ¬ strike n a b p q r := by
  unfold strike
  omega

theorem thirdOnly (n a b p q r : Nat) (h : strike n a b p q r) :
    n = 1 ∧ r ≠ p ∧ r ≠ q := by
  unfold strike at h
  omega

theorem externalStock (outside issued : Nat) (h : outside + issued = 2)
    (canGive : 0 < outside) :
    outside - 1 + (issued + 1) = 2 ∧ issued < 2 := by
  omega

end H212856
