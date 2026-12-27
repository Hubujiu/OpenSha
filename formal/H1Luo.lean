-- Independent boundary obligations. This does not register the stage.
namespace H1Luo

def mayOpen (ownTurn loss : Bool) (begin finish used : Nat) : Prop :=
  ownTurn = false ∧ loss = true ∧ used ≤ begin ∧ begin < finish

theorem own_turn (loss : Bool) (a b c : Nat) : ¬ mayOpen true loss a b c := by
  simp [mayOpen]

theorem consumed (ownTurn loss : Bool) (a b : Nat) : ¬ mayOpen ownTurn loss a b b := by
  unfold mayOpen
  omega

-- Only the initial target is chosen. Propagation belongs to the damage kernel.
def fire (red alive : Bool) (owner target : Nat) : Nat :=
  if red && alive && owner != target then 2 else 0

theorem black (alive : Bool) (owner target : Nat) :
    fire false alive owner target = 0 := by simp [fire]
theorem self (red alive : Bool) (owner : Nat) :
    fire red alive owner owner = 0 := by simp [fire]
theorem dead (red : Bool) (owner target : Nat) :
    fire red false owner target = 0 := by simp [fire]
theorem hits_other (owner target : Nat) (h : owner ≠ target) :
    fire true true owner target = 2 := by simp [fire,h]

end H1Luo
