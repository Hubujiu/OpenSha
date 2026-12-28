namespace H23439

def give (owner target gap : Nat) (accept : Bool) : Prop :=
  accept = true ∧ gap ≤ 1 ∧ owner ≠ target

theorem selfDrawOnly (seat : Nat) : ¬ give seat seat 0 true := by
  simp [give]

theorem declined (a b d : Nat) : ¬ give a b d false := by
  simp [give]

theorem near (a b d : Nat) (h : give a b d true) : d ≤ 1 := h.2.1

def equipGift (owner target gap : Nat) (accept equipment recipientAccept : Bool) : Prop :=
  give owner target gap accept ∧ equipment = true ∧ recipientAccept = true

theorem noSelfEquip (seat : Nat) : ¬ equipGift seat seat 0 true true true := by
  simp [equipGift, give]

theorem refusalNoEquip (a b d : Nat) (x y : Bool) : ¬ equipGift a b d x y false := by
  simp [equipGift]

theorem ordinaryGiftNoEquip (a b d : Nat) (x y : Bool) : ¬ equipGift a b d x false y := by
  simp [equipGift]
end H23439
