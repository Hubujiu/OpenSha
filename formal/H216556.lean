-- 16556@37397, local turn/round rules only. Native stack, life-cycle
-- wiring and the usage kernel are outside this model.
namespace H216556

def reward (sizes : List Nat) (n : Nat) : Nat :=
  if n ∈ sizes then 0 else 2

theorem repeatSize (sizes : List Nat) (n : Nat) :
    reward (n :: sizes) n = 0 := by simp [reward]

theorem distinctSize (a b : Nat) (h : a ≠ b) : reward [b] a = 2 := by
  simp [reward, h]

def refund (count : Nat) (first charged : Bool) :=
  if first && charged then count - 1 else count

theorem firstSlash (n : Nat) : refund (n+1) true true = n := rfl

theorem response (n : Nat) (first : Bool) : refund n first false = n := by
  cases first <;> rfl

def pact (made now owner other actor target : Nat) : Prop :=
  made = now ∧ ((actor = owner ∧ target = other) ∨ (actor = other ∧ target = owner))

theorem reciprocal (r k a b x y : Nat) : pact r k a b x y → pact r k a b y x := by
  rintro ⟨h, ⟨hx,hy⟩ | ⟨hx,hy⟩⟩
  · exact ⟨h, Or.inr ⟨hy,hx⟩⟩
  · exact ⟨h, Or.inl ⟨hy,hx⟩⟩

theorem expires (r k a b x y : Nat) (h : r ≠ k) : ¬ pact r k a b x y :=
  fun settled => h settled.1

end H216556
