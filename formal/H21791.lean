-- Independent boundary checks for msgs-1791-classic. Does not install
-- a new native ability or claim to certify the complete TypeScript match.
namespace H21791

def options (available reachable slash : Bool) : Bool × Bool :=
  (available && reachable && slash, available)

theorem distant (slash : Bool) :
    options true false slash = (false, true) := by simp [options]

theorem once (reachable slash : Bool) :
    options false reachable slash = (false, false) := by simp [options]

def awaken (hand : Nat) (spent : Bool) := hand == 0 && !spent

theorem awake_empty (hand : Nat) (spent : Bool) :
    awaken hand spent = true ↔ hand = 0 ∧ spent = false := by simp [awaken]

def survey (living : Nat) := if living < 4 then 3 else 5

theorem sizes (living : Nat) :
    (survey living = 3 ↔ living < 4) ∧ (survey living = 5 ↔ 4 ≤ living) := by
  unfold survey
  split <;> simp_all <;> omega

def again (seen top bottom : Nat) := 0 < seen ∧ top = 0 ∧ top + bottom = seen

theorem all_bottom (seen top bottom : Nat) (splitCards : top + bottom = seen) :
    again seen top bottom ↔ 0 < seen ∧ bottom = seen := by
  unfold again
  omega
end H21791
