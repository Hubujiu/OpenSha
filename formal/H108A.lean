namespace H108A

def awaken (used injured helped : Bool) := !used && injured && helped
def gained (hp cap : Nat) := (min (hp + 1) (cap + 1),cap + 1)
def protect (mark : Option Nat) (target amount : Nat) :=
  if mark = some target then (none, 0, amount) else (mark, amount, 0)

theorem cannot_reawaken (injured helped : Bool) : awaken true injured helped = false := rfl
theorem unhelped (used injured : Bool) : awaken used injured false = false := by
  simp [awaken]
theorem growth (hp cap : Nat) (h : hp ≤ cap) :
    gained hp cap = (hp+1,cap+1) := by
  simp [gained, Nat.min_eq_left (Nat.add_le_add_right h 1)]
theorem redirect_once (t n : Nat) :
    protect (some t) t n = (none,0,n) ∧ protect none t n = (none,n,0) := by
  simp [protect]
theorem other_target (t u n : Nat) (h : t ≠ u) :
    protect (some t) u n = (some t,n,0) := by
  simp [protect,h]

inductive Lot where
  | best | good | middle | bad | worst
def applyLot (face : Lot) (amount : Nat) :=
  match face with
  | .best => 0
  | .good | .middle => min amount 1
  | .bad | .worst => amount + 1

theorem no_hit (n : Nat) : applyLot .best n = 0 := rfl
theorem good_cap (n : Nat) (pos : n > 0) : applyLot .good n = 1 := by
  exact Nat.min_eq_right pos
theorem middle_cap (n : Nat) : applyLot .middle n ≤ 1 := Nat.min_le_right n 1
theorem extra_one (n : Nat) : applyLot .worst n = n + 1 := rfl

end H108A
