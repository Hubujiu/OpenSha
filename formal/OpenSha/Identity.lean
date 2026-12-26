import OpenSha.Logic
import OpenSha.Rules

namespace OpenSha.Identity
open Expr Rules

-- Role ids: lord 0, loyalist 1, rebel 2, spy 3.
-- Outcome ids: ongoing 0, lord and loyalists 1, rebels 2, last spy 3.
def loyalCount := sel (le 7 (arg 0)) 2 1
def lordBonus := both (eq (arg 0) 0) (le 5 (arg 1))

theorem loyal_formula (n : Int) : loyalCount.eval [n] = if 7 ≤ n then 2 else 1 := by
  change (if (if 7 ≤ n then (1:Int) else 0) = 1 then (2:Int) else 1) = _
  simp

theorem bonus_iff (role n : Int) : lordBonus.eval [role,n] = 1 ↔ role = 0 ∧ 5 ≤ n := by
  change min (if role = 0 then (1:Int) else 0) (if 5 ≤ n then 1 else 0) = 1 ↔ _
  repeat' first | split | omega

-- seats, lords, loyalists, rebels, spies, role at first seat
def layout : Test :=
  .le 4 (arg 0) ⋏ .le (arg 0) 8 ⋏ .eq (arg 1) 1 ⋏
  .eq (arg 2) loyalCount ⋏ .eq (arg 3) (arg 0 - 1 - arg 2 - arg 4) ⋏
  (.eq (arg 4) 1 ⋎ (.eq (arg 4) 2 ⋏ .eq (arg 0) 8)) ⋏ .eq (arg 5) 0

def LayoutSpec (n l t r s first : Int) : Prop :=
  4 ≤ n ∧ n ≤ 8 ∧ l = 1 ∧ t = (if 7 ≤ n then 2 else 1) ∧
  r = n - 1 - t - s ∧ (s = 1 ∨ (s = 2 ∧ n = 8)) ∧ first = 0

theorem layout_iff (n l t r s first : Int) :
    layout.code.eval [n,l,t,r,s,first] = 1 ↔ LayoutSpec n l t r s first := by
  rw [Test.correct]
  change (4 ≤ n ∧ n ≤ 8 ∧ l = 1 ∧ t = loyalCount.eval [n] ∧
    r = n - 1 - t - s ∧ (s = 1 ∨ (s = 2 ∧ n = 8)) ∧ first = 0) ↔ _
  rw [loyal_formula]; rfl

theorem roles_exhaustive (n l t r s first : Int) (h : LayoutSpec n l t r s first) :
    n = l + t + r + s ∧ 1 ≤ r ∧ 1 ≤ s ∧ (s = 2 → n = 8) := by
  unfold LayoutSpec at h
  split at h <;> omega

-- alive lord, total living seats, living rebels, living spies
def outcome := sel (eq (arg 0) 0)
  (sel (both (eq (arg 1) 1) (eq (arg 3) 1)) 3 2)
  (sel (both (eq (arg 2) 0) (eq (arg 3) 0)) 1 0)

def result (lord living rebels spies : Int) : Int :=
  if lord = 0 then if living = 1 ∧ spies = 1 then 3 else 2
  else if rebels = 0 ∧ spies = 0 then 1 else 0

theorem outcome_correct (l n r s : Int) :
    outcome.eval [l,n,r,s] = result l n r s := by
  change (if (if l = 0 then (1:Int) else 0) = 1 then
    if min (if n = 1 then (1:Int) else 0) (if s = 1 then 1 else 0) = 1 then (3:Int) else 2
    else if min (if r = 0 then (1:Int) else 0) (if s = 0 then 1 else 0) = 1 then 1 else 0) = _
  unfold result
  by_cases hl : l = 0
  · simp [hl]; repeat' first | split | omega
  · simp [hl]; repeat' first | split | omega

theorem spy_iff (l n r s : Int) :
    result l n r s = 3 ↔ l = 0 ∧ n = 1 ∧ s = 1 := by
  unfold result; repeat' first | split | omega
theorem lord_iff (l n r s : Int) :
    result l n r s = 1 ↔ l ≠ 0 ∧ r = 0 ∧ s = 0 := by
  unfold result; repeat' first | split | omega
theorem rebels_iff (l n r s : Int) :
    result l n r s = 2 ↔ l = 0 ∧ ¬ (n = 1 ∧ s = 1) := by
  unfold result; repeat' first | split | omega
theorem ongoing_iff (l n r s : Int) :
    result l n r s = 0 ↔ l ≠ 0 ∧ (r ≠ 0 ∨ s ≠ 0) := by
  unfold result; repeat' first | split | omega

-- outcome, role, life (0 alive, 1 dying, 2 dead).
def winner : Test :=
  (.eq (arg 0) 1 ⋏ (.eq (arg 1) 0 ⋎ .eq (arg 1) 1)) ⋎
  (.eq (arg 0) 2 ⋏ .eq (arg 1) 2) ⋎
  (.eq (arg 0) 3 ⋏ .eq (arg 1) 3 ⋏ .lt (arg 2) 2)
def Won (res role life : Int) : Prop :=
  (res = 1 ∧ (role = 0 ∨ role = 1)) ∨
  (res = 2 ∧ role = 2) ∨ (res = 3 ∧ role = 3 ∧ life < 2)
theorem winner_iff (res role life : Int) :
    winner.code.eval [res,role,life] = 1 ↔ Won res role life := by
  rw [Test.correct]; rfl
theorem dead_loyalist_wins : winner.code.eval [1,1,2] = 1 := by decide
theorem dead_spy_never_wins (res : Int) : winner.code.eval [res,3,2] ≠ 1 := by
  rw [Ne, winner_iff]; unfold Won; omega

end OpenSha.Identity
