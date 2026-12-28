namespace OpenSha.Msgs3170

def reduced (base hp cap : Nat) := max 1 (base - (cap - hp))
theorem floor_one (b h k) : 1 ≤ reduced b h k := Nat.le_max_left _ _
theorem monotone (b h k : Nat) (positive : 1 ≤ b) : reduced b h k ≤ b := by
  unfold reduced
  omega

def bill (range : Nat) (hand paid : List Nat) : Prop :=
  paid.length = range ∧ paid.Nodup ∧ ∀ i ∈ paid, i ∈ hand

theorem exact_price {r h p} (ok : bill r h p) : p.length = r := ok.1
theorem no_duplicate (r h c cs) : ¬ bill r h (c :: c :: cs) := by simp [bill]

end OpenSha.Msgs3170
