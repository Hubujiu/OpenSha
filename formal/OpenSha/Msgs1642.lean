namespace OpenSha.Msgs1642

def offered (owner actor active : Nat) := owner = actor ∨ owner = active
theorem unrelated (o a t : Nat) (h : o ≠ a) (k : o ≠ t) : ¬offered o a t := by
  simp [offered,h,k]

def quota (base : Nat) (play reduced : Bool) :=
  if play && reduced then base - 1 else base

theorem exhausted : quota 0 true true = 0 := rfl
theorem once (n : Nat) : quota (n+1) true true = n := rfl
theorem expired (n : Nat) (b : Bool) : quota n false b = n := rfl

end OpenSha.Msgs1642
