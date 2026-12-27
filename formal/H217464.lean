-- Local arithmetic for 17496 and discard eligibility for 17498.
-- Card-name normalization, deck supply and the action stack are host facts.
namespace H217464

def refill (accept : Bool) (names hand : Nat) : Nat :=
  if accept then names - hand else 0

theorem decline (names hand : Nat) : refill false names hand = 0 := rfl

theorem fill (names hand : Nat) (h : hand ≤ names) :
    hand + refill true names hand = names := by
  simp [refill, Nat.add_sub_of_le h]

theorem noExcess (names hand : Nat) (h : names ≤ hand) :
    refill true names hand = 0 := by
  simp [refill, Nat.sub_eq_zero_of_le h]

def eligible (thenTurn now card : Nat) (facts waste : List Nat) : Prop :=
  thenTurn = now ∧ card ∈ facts ∧ card ∈ waste

theorem expired (t k id : Nat) (f w : List Nat) (h : t ≠ k) :
    ¬ eligible t k id f w := fun hit => h hit.1

theorem departed (t k id : Nat) (f w : List Nat) (h : id ∉ w) :
    ¬ eligible t k id f w := fun hit => h hit.2.2

theorem unrelated (t k id : Nat) (f w : List Nat) (h : id ∉ f) :
    ¬ eligible t k id f w := fun hit => h hit.2.1

end H217464
