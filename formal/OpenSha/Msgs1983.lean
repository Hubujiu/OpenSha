namespace OpenSha.Msgs1983

def key := "msgs-1983-classic"
def window (v : String) (owner actor phase : Nat) (paid earned repeated : Bool) :=
  v == key && owner == actor && ((phase == 3 && !paid) || (phase == 5 && earned && !repeated))

theorem no_repeat (a : Nat) (paid earned : Bool) :
    window key a a 5 paid earned true = false := by simp [window]
theorem only_after_draw (a : Nat) (paid used : Bool) :
    window key a a 5 paid false used = false := by simp [window]
theorem once_play (a : Nat) (earned used : Bool) :
    window key a a 3 true earned used = false := by simp [window]
def bonus (hp other : Int) (hand count : Nat) := decide (other ≤ hp ∨ count ≤ hand)
theorem strict_denial {hp other : Int} {hand count : Nat} :
    bonus hp other hand count = false ↔ hp < other ∧ hand < count := by
  simp [bonus]
end OpenSha.Msgs1983
