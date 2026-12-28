namespace H2236
def grants (sent batch : Nat) : Prop := sent < 2 ∧ 2 ≤ sent + batch
theorem second_in_batch {sent batch : Nat} (h : grants sent batch) :
    0 < batch ∧ (sent = 0 ∨ sent = 1) := by
  unfold grants at h
  omega
theorem one_offer {sent batch : Nat} (h : grants sent batch) (more later : Nat) :
    ¬ grants (sent + batch + more) later := by
  unfold grants at *
  omega
def legal (i owner recipient : Nat) (live paid : List Nat) (rev atRev : Nat) :=
  i = owner ∧ i ≠ recipient ∧ i ∈ live ∧ recipient ∈ live ∧ recipient ∉ paid ∧ rev = atRev
theorem no_repeat (i o r d e : Nat) (xs ys : List Nat) :
    ¬ legal i o r xs (r::ys) d e := by simp [legal]
theorem no_stale (i o r d e : Nat) (xs ys : List Nat) (h : d ≠ e) :
    ¬ legal i o r xs ys d e := by simp [legal,h]
end H2236
