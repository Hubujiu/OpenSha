namespace OpenSha.Msgs3990

def store (points : Nat) (cards : List Nat) : Prop :=
  cards.length ≤ points ∧ cards.Nodup

theorem single_point (a b : Nat) : ¬ store 1 [a,b] := by simp [store]
theorem unique (n a : Nat) : ¬ store n [a,a] := by simp [store]

def release (marks : Nat) := (0, 2 * marks, marks)
def extra (turnOwner playPhase : Bool) (marks : Nat) :=
  if turnOwner && playPhase then marks else 0

theorem ratio (n : Nat) : (release n).2.1 = 2 * (release n).2.2 := rfl
theorem consumed (n : Nat) : release (release n).1 = (0,0,0) := rfl
theorem no_borrow (n : Nat) (phase : Bool) : extra false phase n = 0 := rfl
theorem no_carry (n : Nat) (owner : Bool) : extra owner false n = 0 := by simp [extra]

end OpenSha.Msgs3990
