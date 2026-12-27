namespace H212848

def blocks (owner rival source target : Nat) := rival = source ∧ owner = target

theorem ownerOnly (o r s t : Nat) (h : t ≠ o) : ¬ blocks o r s t := by
  unfold blocks
  omega

theorem tiePenalty (rank : Nat) : ¬ rank > rank := by omega

end H212848
