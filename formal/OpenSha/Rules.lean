import OpenSha.VM

/-! Integer rules compiled into the executable game. The row schemas are
documented next to each rule. Indicators use 0 / 1. -/
namespace OpenSha.Rules
open Expr

def sel := Expr.ite
def both := Expr.lo
def either := Expr.hi

-- forward gap, reverse gap, defender's horse, attacker's total reduction
def distance := hi 1 (lo (arg 0) (arg 1) + arg 2 - arg 3)
theorem distance_formula (f r d a : Int) :
    distance.eval [f,r,d,a] = max 1 (min f r + d - a) := by rfl
theorem distance_positive (f r d a : Int) : 1 ≤ distance.eval [f,r,d,a] := by
  rw [distance_formula]; omega
theorem distance_symmetric_gaps (f r d a : Int) :
    distance.eval [f,r,d,a] = distance.eval [r,f,d,a] := by
  rw [distance_formula, distance_formula]; omega
theorem distance_mount_monotone (f r d a : Int) :
    distance.eval [f,r,d,a+1] ≤ distance.eval [f,r,d,a] ∧
    distance.eval [f,r,d,a] ≤ distance.eval [f,r,d+1,a] := by
  simp only [distance_formula]; omega

-- attacks already used, base allowance, unlimited effect
def canAttack := either (lt (arg 0) (arg 1)) (eq (arg 2) 1)
theorem attack_iff (n limit unlimited : Int) :
    canAttack.eval [n,limit,unlimited] = 1 ↔ n < limit ∨ unlimited = 1 := by
  change max (if n < limit then (1:Int) else 0) (if unlimited = 1 then 1 else 0) = 1 ↔ _
  split <;> split <;> omega

-- current health, maximum health, recovery points
def recover := lo (arg 1) (arg 0 + hi 0 (arg 2))
theorem recovery_formula (hp cap n : Int) :
    recover.eval [hp,cap,n] = min cap (hp + max 0 n) := by rfl
theorem recovery_bounds (hp cap n : Int) (h : hp ≤ cap) :
    hp ≤ recover.eval [hp,cap,n] ∧ recover.eval [hp,cap,n] ≤ cap := by
  rw [recovery_formula]; omega
theorem rescue_recovers (hp cap : Int) (h : hp ≤ 0) (hc : 0 < cap) :
    recover.eval [hp,cap,1] = hp + 1 := by
  rw [recovery_formula]; omega

-- pending damage, fire against 藤甲, 白银狮子 active
def armor := sel (le (arg 0) 0) 0
  (sel (eq (arg 2) 1) 1 (arg 0 + sel (eq (arg 1) 1) 1 0))
theorem armor_formula (n fire lion : Int) : armor.eval [n,fire,lion] =
    if n ≤ 0 then 0 else if lion = 1 then 1 else n + (if fire = 1 then 1 else 0) := by
  change (if (if n ≤ 0 then (1:Int) else 0) = 1 then (0:Int) else
    if (if lion = 1 then (1:Int) else 0) = 1 then 1 else
    n + (if (if fire = 1 then (1:Int) else 0) = 1 then 1 else 0)) = _
  simp
theorem lion_cap (n fire : Int) : 0 ≤ armor.eval [n,fire,1] ∧ armor.eval [n,fire,1] ≤ 1 := by
  rw [armor_formula]; split <;> simp
theorem armor_nonnegative (n fire lion : Int) : 0 ≤ armor.eval [n,fire,lion] := by
  rw [armor_formula]; repeat' first | split | omega

-- hp, maximum. A live seat can be alive (0), dying (1) or dead directly (2).
def life := sel (le (arg 1) 0) 2 (sel (le (arg 0) 0) 1 0)
theorem life_formula (hp cap : Int) : life.eval [hp,cap] =
    if cap ≤ 0 then 2 else if hp ≤ 0 then 1 else 0 := by
  change (if (if cap ≤ 0 then (1:Int) else 0) = 1 then (2:Int) else
    if (if hp ≤ 0 then (1:Int) else 0) = 1 then 1 else 0) = _
  simp
theorem dying_iff (hp cap : Int) :
    life.eval [hp,cap] = 1 ↔ 0 < cap ∧ hp ≤ 0 := by
  rw [life_formula]; repeat' first | split | omega
theorem zero_max_dies (hp : Int) : life.eval [hp,0] = 2 := by
  rw [life_formula]; simp

-- Number of overflow cards, and hand limit, with no negative limits.
def handLimit := hi 0 (arg 0)
def overflow := hi 0 (arg 0 - hi 0 (arg 1))
theorem limit_formula (hp : Int) : handLimit.eval [hp] = max 0 hp := by rfl
theorem discard_formula (cards hp : Int) :
    overflow.eval [cards,hp] = max 0 (cards - max 0 hp) := by rfl
theorem discard_exact (cards hp : Int) (h : 0 ≤ cards) :
    cards - overflow.eval [cards,hp] = min cards (max 0 hp) := by
  rw [discard_formula]; omega

-- Nature = non-normal, target linked, already propagated, actual damage.
def spreads := both (both (eq (arg 0) 1) (eq (arg 1) 1))
                     (both (eq (arg 2) 0) (lt 0 (arg 3)))
theorem spreads_iff (element linked propagated amount : Int) :
    spreads.eval [element,linked,propagated,amount] = 1 ↔
    element = 1 ∧ linked = 1 ∧ propagated = 0 ∧ 0 < amount := by
  change min (min (if element = 1 then (1:Int) else 0) (if linked = 1 then 1 else 0))
    (min (if propagated = 0 then 1 else 0) (if 0 < amount then 1 else 0)) = 1 ↔ _
  repeat' first | split | omega
theorem no_second_wave (element linked amount : Int) :
    spreads.eval [element,linked,1,amount] ≠ 1 := by
  rw [Ne, spreads_iff]; simp

-- mode: 0 乐不思蜀, 1 兵粮寸断, 2 闪电. Suit: ♠ ♥ ♣ ♦ = 0 1 2 3.
def delayHit := sel (eq (arg 0) 0) (sel (eq (arg 1) 1) 0 1)
  (sel (eq (arg 0) 1) (sel (eq (arg 1) 2) 0 1)
    (both (eq (arg 1) 0) (both (le 2 (arg 2)) (le (arg 2) 9))))
theorem lightning_iff (suit rank : Int) :
    delayHit.eval [2,suit,rank] = 1 ↔ suit = 0 ∧ 2 ≤ rank ∧ rank ≤ 9 := by
  change min (if suit = 0 then (1:Int) else 0)
    (min (if 2 ≤ rank then 1 else 0) (if rank ≤ 9 then 1 else 0)) = 1 ↔ _
  repeat' first | split | omega
theorem indulgence_iff (suit rank : Int) :
    delayHit.eval [0,suit,rank] = 1 ↔ suit ≠ 1 := by
  change (if (if suit = 1 then (1:Int) else 0) = 1 then (0:Int) else 1) = 1 ↔ _
  repeat' first | split | omega
theorem shortage_iff (suit rank : Int) :
    delayHit.eval [1,suit,rank] = 1 ↔ suit ≠ 2 := by
  change (if (if suit = 2 then (1:Int) else 0) = 1 then (0:Int) else 1) = 1 ↔ _
  repeat' first | split | omega

end OpenSha.Rules
