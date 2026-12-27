namespace H212997

def gain (charge : Nat) (already : Bool) := if already then charge else min 7 (charge + 1)

theorem cap (charge : Nat) : gain charge false ≤ 7 := by
  simp [gain]
  omega

theorem once (charge : Nat) : gain (gain charge false) true = gain charge false := by
  simp [gain]

theorem rallyCount (charge targets : Nat) (h : targets ≤ charge) :
    charge - targets + targets = charge := by omega

end H212997
