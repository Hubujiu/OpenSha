-- Preview-only obligations. No registration in the standard identity kernel.
namespace H1YiLiu

theorem hand_budget (n : Nat) : 2 * (n / 2) ≤ n ∧ n < 2 * (n / 2 + 1) := by omega

theorem round_cap (rank round : Nat) : rank + min 4 round ≤ rank + 4 := by omega

theorem opponent_budget_unchanged (actor other : Nat) :
    ((actor - 1, other) : Nat × Nat).2 = other := rfl

theorem draw_to_max (cards hpMax : Nat) (h : cards < hpMax) :
    cards + (hpMax - cards) = hpMax := by omega

end H1YiLiu
