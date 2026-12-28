import Std

namespace OpenSha.H4C26

/- Local specification of the decision contracts. It does not certify the
   TypeScript dispatcher or any full identity/ranked replay. -/
def assaultAllowed (owner target : Nat) (alive inRangeAfterCost : Bool) (used : List Nat) : Bool :=
  (owner != target) && alive && inRangeAfterCost && !used.contains target

theorem assault_distinct {owner target : Nat} {alive r : Bool} {used : List Nat}
    (h : assaultAllowed owner target alive r used = true) : owner ≠ target := by
  simp [assaultAllowed] at h
  exact h.1.1.1

theorem assault_not_twice {owner target : Nat} {alive r : Bool} {used : List Nat} :
    assaultAllowed owner target alive r (target :: used) = false := by
  simp [assaultAllowed]

theorem assault_requires_range {owner target : Nat} {alive : Bool} {used : List Nat} :
    assaultAllowed owner target alive false used = false := by
  simp [assaultAllowed]

theorem assault_no_two_use_cap :
    assaultAllowed 0 3 true true [1,2] = true := by decide

def mayGive (given : Nat) : Bool := given < 2

theorem no_third_gift (given : Nat) (h : 2 ≤ given) : mayGive given = false := by
  simp [mayGive, Nat.not_lt.mpr h]

def compareWin (left right : Nat) : Bool := right < left

theorem tied_comparison_loses (rank : Nat) : compareWin rank rank = false := by
  simp [compareWin]

def bonus (hand cap : Nat) : Nat := if hand < cap then 1 else 0

theorem bonus_at_cap (hand cap : Nat) (h : cap ≤ hand) : bonus hand cap = 0 := by
  simp [bonus, Nat.not_lt.mpr h]

theorem bonus_below_cap (hand cap : Nat) (h : hand < cap) : bonus hand cap = 1 := by
  simp [bonus,h]

end OpenSha.H4C26
