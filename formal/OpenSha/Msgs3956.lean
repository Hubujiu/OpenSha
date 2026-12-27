namespace OpenSha.Msgs3956

def choose (actor target : Nat) (current : Option Nat) :=
  if current.isNone && actor != target then some target else current

theorem other_only (a) : choose a a none = none := by simp [choose]
theorem stable (a t prior) : choose a t (some prior) = some prior := by simp [choose]

inductive Event where | hit (n : Nat) | heal (n : Nat) | lose (n : Nat)

def mirror (protectedSeat victim : Nat) (event : Event) : Option Event :=
  if protectedSeat = victim then
    match event with
    | .lose _ => none
    | e => some e
  else none

theorem same_damage (s n) : mirror s s (.hit n) = some (.hit n) := by simp [mirror]
theorem same_heal (s n) : mirror s s (.heal n) = some (.heal n) := by simp [mirror]
theorem no_loss (s t n) : mirror s t (.lose n) = none := by simp [mirror]

def redDraw (aid target : Nat) := if aid = target then 2 else 1

theorem double_iff (a t) : redDraw a t = 2 ↔ a = t := by simp [redDraw]

def spendPoint (amount used : Nat) : Option Nat :=
  if used < amount then some (used + 1) else none

theorem bounded {amount used next} (ok : spendPoint amount used = some next) :
    next ≤ amount ∧ used < next := by
  unfold spendPoint at ok
  split at ok
  · simp at ok
    omega
  · contradiction

end OpenSha.Msgs3956
