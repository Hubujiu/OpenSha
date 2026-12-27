namespace OpenSha.Msgs1190

def losses (a b : Nat) : Nat × Nat :=
  (if b < a then 0 else 1, if a < b then 0 else 1)

theorem tie (a : Nat) : losses a a = (1, 1) := by simp [losses]
theorem strict_win (a b : Nat) (h : b < a) : losses a b = (0, 1) := by
  simp [losses, h, Nat.not_lt_of_ge (Nat.le_of_lt h)]
theorem reverse_win (a b : Nat) (h : a < b) : losses a b = (1, 0) := by
  simp [losses, h, Nat.not_lt_of_ge (Nat.le_of_lt h)]

def grant (lord : Bool) (printed tags : List Nat) :=
  if lord then [] else printed.filter (fun id => tags.contains id)

theorem no_double (printed tags : List Nat) : grant true printed tags = [] := rfl
theorem printed_only (id : Nat) (lord : Bool) (printed tags : List Nat)
    (h : id ∈ grant lord printed tags) : id ∈ printed ∧ id ∈ tags := by
  cases lord <;> simp [grant] at h <;> exact h

def veto (active ordinary delayed counter : Bool) :=
  active && (if counter then ordinary else delayed)

theorem hidden (ordinary delayed counter : Bool) :
    veto false ordinary delayed counter = false := rfl

end OpenSha.Msgs1190
