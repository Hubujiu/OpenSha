import Std
namespace OpenSha.Msgs263

def offer (points i : Nat) (used : List Nat) := i < points ∧ i ∉ used
theorem no_repeat (n i : Nat) (used : List Nat) : ¬ offer n i (i :: used) := by
  simp [offer]
theorem no_overdraw {n i : Nat} (used : List Nat) (h : n ≤ i) : ¬ offer n i used := by
  unfold offer; omega

def store (hand power : Nat) := (hand+1-1,power+1)
theorem payment (hand power : Nat) : store hand power = (hand,power+1) := by simp [store]

def eligible (pile : Nat) (prepare awake : Bool) := pile ≥ 3 ∧ prepare = true ∧ awake = false
theorem wake_once (n : Nat) : ¬ eligible n true true := by simp [eligible]
theorem not_early (n : Nat) (h : n < 3) : ¬ eligible n true false := by unfold eligible; omega

def healThenShrink (hp cap : Nat) := min (hp+1) (cap-1)
theorem heal_bound (hp cap : Nat) (h : hp < cap) : healThenShrink hp cap < cap := by
  unfold healThenShrink; omega

def strike (mine theirs drawn : Nat) (self : Bool) :=
  (mine + if self then drawn else 0) < (theirs + drawn)
theorem never_self (n drawn : Nat) : ¬ strike n n drawn true := by simp [strike]
theorem strictly_more (m n : Nat) : strike m n 2 false ↔ m < n+2 := by simp [strike]
end OpenSha.Msgs263
