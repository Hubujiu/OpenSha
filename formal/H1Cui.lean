-- Local obligations only. No change to the shared scenario kernel.
namespace H1Cui

def qualifies (rank count : Nat) (remaining : List Nat) : Prop :=
  rank > count ∧ ∀ n ∈ remaining, rank < n

theorem unique_low (n count : Nat) (xs : List Nat) (h : n ∈ xs) :
    ¬ qualifies n count xs := by
  intro enabled
  exact (Nat.lt_irrefl n) (enabled.2 n h)

theorem activation_bound (n count : Nat) (xs : List Nat)
    (valid : n ≤ 13) (enabled : qualifies n count xs) : count + 1 ≤ 13 :=
  Nat.le_trans enabled.1 valid

theorem suit_cap (friends : Nat) : 1 + min 3 friends ≤ 4 := by omega

def losses (n : Nat) (ranks : List Nat) := ranks.filter (fun k => decide (k ≥ n))

theorem discard_exact (n k : Nat) (xs : List Nat) :
    k ∈ losses n xs ↔ k ∈ xs ∧ k ≥ n := by simp [losses]

theorem restored (n : Nat) (xs : List Nat) :
    losses n xs = [] ↔ ∀ k ∈ xs, k < n := by
  induction xs with
  | nil => simp [losses]
  | cons x xs ih =>
    unfold losses at *
    by_cases h : x ≥ n
    · simp [h, Nat.not_lt.mpr h]
    · simp [h, Nat.lt_of_not_ge h, ih]

end H1Cui
