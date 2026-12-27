-- Local decision boundaries for msgs-440-classic, not whole-match replay.
namespace H2440

def survey (alive : Nat) := if alive < 4 then 3 else 5

theorem survey_size (alive : Nat) :
    (survey alive = 3 ↔ alive ≤ 3) ∧ (survey alive = 5 ↔ 4 ≤ alive) := by
  unfold survey
  split <;> simp_all <;> omega

def repeatable (opened asked : Bool) (seen top : Nat) :=
  opened = true ∧ asked = false ∧ 0 < seen ∧ top = 0

theorem repeat_once (opened : Bool) (seen top : Nat) :
    ¬ repeatable opened true seen top := by simp [repeatable]

theorem all_bottom (seen top bottom : Nat) (splitCards : top + bottom = seen) :
    repeatable true false seen top ↔ 0 < seen ∧ bottom = seen := by
  simp [repeatable]
  omega

def blocked (hand : Nat) (slash duel : Bool) := hand = 0 ∧ (slash = true ∨ duel = true)

theorem unprotected (hand : Nat) (slash duel : Bool) :
    ¬ blocked (hand + 1) slash duel := by simp [blocked]
end H2440
