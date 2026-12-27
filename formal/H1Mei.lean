namespace H1Mei

def reward (requested missing : Nat) := min requested missing
def debt (damage : Nat) := if damage > 0 then 1 else 0
def mourning (hand gear : List Nat) (credited : Bool) :=
  (if credited then [] else hand, gear)

theorem capped_reward (n m : Nat) : reward n m ≤ m := by
  exact Nat.min_le_right n m

theorem once_per_hit (n : Nat) (positive : 0 < n) : debt n = 1 := by
  simp [debt, positive]

theorem prevented : debt 0 = 0 := rfl

theorem heart_in_hand (cards : List Nat) (heart : Nat → Bool) (id : Nat)
    (h : id ∈ cards.filter heart) : id ∈ cards ∧ heart id = true := by
  exact List.mem_filter.mp h

theorem credited_hand_only (h e : List Nat) : mourning h e true = ([], e) := rfl
theorem uncredited_noop (h e : List Nat) : mourning h e false = (h, e) := rfl

end H1Mei
