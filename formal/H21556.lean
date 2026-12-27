namespace H21556
def ride (base : Nat) := max 1 (base - 1)
theorem floor (n : Nat) : 1 ≤ ride n := Nat.le_max_left _ _
theorem two : ride 2 = 1 := rfl

def blocked (turn now target actor : Nat) (paid used : Bool) :=
  turn = now ∧ target = actor ∧ paid = used
theorem expired (t k a b : Nat) (x y : Bool) (h : t ≠ k) :
    ¬ blocked t k a b x y := fun hit => h hit.1
theorem different (t k a b : Nat) (x y : Bool) (h : x ≠ y) :
    ¬ blocked t k a b x y := fun hit => h hit.2.2
end H21556
