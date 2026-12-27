namespace H111B

def blocked (party hand sameName alive expired : Bool) :=
  party && hand && sameName && alive && !expired

theorem onDeath (p h n e : Bool) : blocked p h n false e = false := by simp [blocked]
theorem onExpiry (p h n a : Bool) : blocked p h n a true = false := by simp [blocked]
theorem equipment (p n a e : Bool) : blocked p false n a e = false := by simp [blocked]

def measure (draw : Bool) := if draw then (2,0,true) else (0,1,false)
theorem exclusive (d : Bool) : (measure d).1 = 0 ∨ (measure d).2.1 = 0 := by
  cases d <;> simp [measure]

def rangeOK (printed inRange : Bool) := printed || inRange
theorem slash (x : Bool) : rangeOK false x = x := rfl
theorem printedAny (x : Bool) : rangeOK true x = true := rfl
theorem penalty (cards : Nat) : min 2 cards ≤ cards := Nat.min_le_right _ _
end H111B
