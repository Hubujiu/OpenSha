namespace H212529

theorem charged (before targets : Nat) (h : targets ≤ before) :
    before - targets + targets = before := by omega

theorem refill (remaining discarded : Nat) : min 4 (remaining + discarded) ≤ 4 := by omega

def allowed (owner actor target : Nat) := target = owner ∨ target = actor

theorem prohibitOther (o a t : Nat) (ho : t ≠ o) (ha : t ≠ a) : ¬ allowed o a t := by
  simp [allowed, ho, ha]

end H212529
