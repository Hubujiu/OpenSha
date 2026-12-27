namespace H214390

theorem equalExchange (old replaced : Nat) (enough : replaced ≤ old) :
    old - replaced + replaced = old := by omega

theorem atMostTwo (used left : Nat) (h : used + left = 2) : used ≤ 2 := by omega

theorem preventCost (hand : Nat) (legal : 2 ≤ hand) : hand - 2 < hand := by omega

end H214390
