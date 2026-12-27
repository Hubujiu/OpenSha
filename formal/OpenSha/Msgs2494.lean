namespace OpenSha.Msgs2494
inductive Response where
  | heal | draw | lose

def compareGear (owner target : Nat) :=
  if target < owner then Response.heal else if owner < target then Response.lose else Response.draw

theorem less (a b : Nat) (h : b < a) : compareGear a b = .heal := by simp [compareGear,h]
theorem equal (a : Nat) : compareGear a a = .draw := by simp [compareGear]
theorem greater (a b : Nat) (h : a < b) : compareGear a b = .lose := by
  simp [compareGear,h,Nat.not_lt_of_ge (Nat.le_of_lt h)]

def selectable (previous chosen : List Nat) :=
  chosen.Nodup ∧ ∀ i ∈ chosen, i ∉ previous

theorem no_repeat (t : Nat) (xs ys : List Nat) (h : t ∈ xs) :
    ¬ selectable xs (t :: ys) := by
  intro legal
  exact legal.2 t (by simp) h
end OpenSha.Msgs2494
