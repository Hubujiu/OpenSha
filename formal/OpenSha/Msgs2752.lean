namespace OpenSha.Msgs2752

def allowed (used : Nat) (rank : Bool) := used < (if rank then 2 else 1)

theorem once (used) (ok : allowed used false) : used = 0 := by
  simp [allowed] at ok
  omega

theorem capped (used rank) (ok : allowed used rank) : used < 2 := by
  cases rank <;> simp [allowed] at ok <;> omega

def exposed (count hp : Nat) := count - hp
theorem hidden (count hp : Nat) (alive : 0 < hp) (more : hp < count) :
    exposed count hp < count := by unfold exposed; omega

def restricted (actor target : Nat) (heal : Bool) :=
  if heal then actor = target else actor ≠ target
theorem exclusive (a b) : ¬(restricted a b true ∧ restricted a b false) := by simp [restricted]

end OpenSha.Msgs2752
