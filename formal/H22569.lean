namespace H22569

def recipient (owner target : Nat) (enteringDying : Bool) : Bool :=
  enteringDying || decide (owner ≠ target)

theorem selfGift (actor : Nat) : recipient actor actor false = false := by
  simp [recipient]

theorem selfRescue (actor : Nat) : recipient actor actor true = true := by
  simp [recipient]

theorem bottomToHand (stock hand : Nat) (available : 0 < stock) :
    (stock - 1) + (hand + 1) = stock + hand := by
  omega
end H22569
