namespace OpenSha.Msgs2224

def key := "msgs-2224-classic"

def window (version : String) (phase owner actor : Nat) :=
  version == key && phase == 5 && actor != owner

theorem other_end {v p o a} (h : window v p o a = true) :
    v = key ∧ p = 5 ∧ a ≠ o := by simp [window] at h; exact ⟨h.1.1,h.1.2,h.2⟩

def outcome (gear : Bool) : Nat × Nat := if gear then (1,0) else (0,1)
theorem exclusive (gear) : (outcome gear).1 + (outcome gear).2 = 1 := by
  cases gear <;> rfl
theorem only_gear_draws (gear) : (outcome gear).1 = 1 ↔ gear = true := by
  cases gear <;> simp [outcome]
theorem no_self (v p a) : window v p a a = false := by simp [window]

end OpenSha.Msgs2224
