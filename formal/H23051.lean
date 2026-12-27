-- Local model of the accepted stance step in vows.ts, after a legal
-- non-self Slash window. No statement about card resolution or UI.
namespace H23051

structure State where
  yin : Bool
  bans : List (Nat × Nat)

def decide (s : State) (owner other : Nat) (accept : Bool) : State :=
  if accept then
    ⟨!s.yin, s.bans ++ [if s.yin then (owner,other) else (other,owner)]⟩
  else s

def nextTurn (s : State) : State := ⟨s.yin, []⟩

theorem decline (s : State) (a b : Nat) : decide s a b false = s := rfl

theorem yang (a b : Nat) (prior : List (Nat × Nat)) :
    decide ⟨false, prior⟩ a b true = ⟨true, prior ++ [(b,a)]⟩ := rfl

theorem yin (a b : Nat) (prior : List (Nat × Nat)) :
    decide ⟨true, prior⟩ a b true = ⟨false, prior ++ [(a,b)]⟩ := rfl

theorem cycle (s : State) (a b c : Nat) :
    nextTurn (decide (nextTurn (decide s a b true)) a c true) = ⟨s.yin, []⟩ := by
  cases s with
  | mk y _ => cases y <;> rfl

end H23051
