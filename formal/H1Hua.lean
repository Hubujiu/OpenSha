-- Isolated obligations for the explicitly enabled preview rule only.
namespace H1Hua

def hits (dodged : Bool) (remaining : Nat) (paid : Bool) : Prop :=
  dodged = false ∨ (0 < remaining ∧ paid = false)

theorem empty_hand (paid : Bool) : ¬hits true 0 paid := by simp [hits]

theorem unpaid (n : Nat) (h : 0 < n) : hits true n false := by simp [hits, h]

theorem paid (n : Nat) : ¬hits true n true := by simp [hits]

theorem use_limit (used : Nat) (h : used < 3) : used + 1 ≤ 3 := by omega

theorem exact_pair (a b : Nat) (h : a ≠ b) : [a,b].Nodup ∧ [a,b].length = 2 := by
  simp [h]

theorem eligible_only (lost chosen : List Nat) (covered : chosen ⊆ lost)
    (seat : Nat) (absent : seat ∉ lost) : seat ∉ chosen := by
  exact fun included => absent (covered included)

end H1Hua
