namespace OpenSha.Msgs3338

def legal (used blocked : List Nat) (family target hp cap : Nat) : Prop :=
  family ∉ used ∧ target ∉ blocked ∧ hp < cap

theorem no_reuse (us bs f t h k) : ¬legal (f :: us) bs f t h k := by simp [legal]
theorem black_lock (us bs f t h k) : ¬legal us (t :: bs) f t h k := by simp [legal]
theorem wounded {us bs f t h k} (ok : legal us bs f t h k) : 0 < k-h := by
  have := ok.2.2
  omega

def faen (flip linked : Bool) := flip || linked
theorem no_unlink : faen false false = false := rfl

end OpenSha.Msgs3338
