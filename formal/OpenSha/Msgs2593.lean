import Std
namespace OpenSha.Msgs2593

def ink (black basic handOrGear used : Bool) := black && !basic && handOrGear && !used
theorem basic_invalid (black owned used : Bool) : ink black true owned used = false := by simp [ink]
theorem paid_once (black basic owned : Bool) : ink black basic owned true = false := by simp [ink]
theorem wrong_zone (black basic used : Bool) : ink black basic false used = false := by simp [ink]

def top (draw : List Nat) (card : Nat) := draw ++ [card]
theorem next_draw (draw : List Nat) (c : Nat) : (top draw c).getLast? = some c := by simp [top]
def assist (user owner : Nat) (spade hurtSelf hurtTarget : Bool) :=
  user ≠ owner ∧ spade = true ∧ (hurtSelf = false ∨ hurtTarget = false)
theorem other_only (u : Nat) (s a b : Bool) : ¬ assist u u s a b := by simp [assist]
theorem both_hurt (u p : Nat) (s : Bool) : ¬ assist u p s true true := by simp [assist]
theorem safe_target {u p : Nat} (h : u ≠ p) : assist u p true true false := by simp [assist,h]
end OpenSha.Msgs2593
