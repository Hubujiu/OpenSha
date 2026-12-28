namespace XuJing

-- Physical identifiers, not translated card names.
def overlap (prev curr : List Nat) := (curr.filter (fun i => prev.contains i)).length
def canUse (prev curr : List Nat) (drawn : Nat) := drawn = overlap prev curr

theorem initial (cards : List Nat) : canUse [] cards 0 := by
  induction cards with
  | nil => rfl
  | cons a xs ih => simpa [canUse,overlap] using ih
theorem shortfall (prev curr : List Nat) (n : Nat) (h : n < overlap prev curr) :
    ¬ canUse prev curr n := Nat.ne_of_lt h

def lostLast (marked departed : List Nat) :=
  marked ≠ [] ∧ ∀ id ∈ marked, id ∈ departed

theorem survivor {marked departed : List Nat} {id : Nat}
    (kept : id ∈ marked) (absent : id ∉ departed) : ¬ lostLast marked departed :=
  fun loss => absent (loss.2 id kept)
theorem noEmptyLoss (departed : List Nat) : ¬ lostLast [] departed := by
  simp [lostLast]

-- The sampled index is in the combined ordered spade pool.
theorem sampleBound (rng count : Nat) (pos : 0 < count) :
    ((1664525 * rng + 1013904223) % 4294967296) * count / 4294967296 < count := by
  apply (Nat.div_lt_iff_lt_mul (by decide : 0 < 4294967296)).mpr
  rw [Nat.mul_comm count]
  exact Nat.mul_lt_mul_of_pos_right (Nat.mod_lt _ (by decide)) pos

end XuJing
