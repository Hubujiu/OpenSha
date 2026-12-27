-- Local obligations for the stage-3 boss adapter, outside the identity kernel.
namespace H1Ye

def lossReady (offTurn lost : Bool) (start stop consumed : Nat) : Prop :=
  offTurn = true ∧ lost = true ∧ consumed ≤ start ∧ start < stop

theorem own_turn (lost : Bool) (a b c : Nat) : ¬ lossReady false lost a b c := by
  simp [lossReady]

theorem no_empty (offTurn lost : Bool) (a c : Nat) : ¬ lossReady offTurn lost a a c := by
  simp [lossReady]

theorem no_replay (offTurn lost : Bool) (a b : Nat) : ¬ lossReady offTurn lost a b b := by
  unfold lossReady
  omega

def recovery (red : Bool) (hp cap : Nat) := if red then min cap (hp + 1) else hp

theorem black (hp cap : Nat) : recovery false hp cap = hp := by rfl
theorem red (hp cap : Nat) (wounded : hp < cap) : recovery true hp cap = hp + 1 := by
  simp [recovery, Nat.min_eq_right wounded]
theorem full (cap : Nat) : recovery true cap cap = cap := by simp [recovery]

end H1Ye
