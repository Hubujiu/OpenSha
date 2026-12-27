import Std
namespace H32200

def riding (d : Nat) := max 1 (d - 1)
theorem riding_floor (d : Nat) : 1 ≤ riding d := by unfold riding; omega
theorem riding_two : riding 2 = 1 := rfl

def duel (slash allowed : Bool) (actor target : Int) : Bool :=
  !slash && allowed && decide (actor ≤ target)

theorem duel_iff (s a : Bool) (x y : Int) :
    duel s a x y = true ↔ s = false ∧ a = true ∧ x ≤ y := by
  simp [duel, and_assoc]
theorem equal_hp (n : Int) : duel false true n n = true := by simp [duel]
theorem slash_blocks (a : Bool) (x y : Int) : duel true a x y = false := rfl
end H32200
