namespace OpenSha.Msgs2846

def appendOnce (seq : Nat) (uses : List Nat) :=
  if seq ∈ uses then uses else seq :: uses

theorem repeated (n : Nat) (xs : List Nat) :
    appendOnce n (appendOnce n xs) = appendOnce n xs := by
  by_cases h : n ∈ xs <;> simp [appendOnce,h]

def reward (uses hp : Nat) (accepted spent : Bool) :=
  if accepted && !spent && decide (hp ≤ uses) then 2 else 0

theorem equal (hp : Nat) : reward hp hp true false = 2 := by simp [reward]
theorem below (hp n : Nat) (h : n < hp) : reward n hp true false = 0 := by
  simp [reward, Nat.not_le.mpr h]
theorem exhausted (hp n : Nat) : reward n hp true true = 0 := rfl

end OpenSha.Msgs2846
