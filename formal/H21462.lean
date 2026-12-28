namespace H21462

def split (xs : List Bool) : Nat × Nat :=
  (xs.count true, xs.count false)

theorem count_all (xs : List Bool) : (split xs).1 + (split xs).2 = xs.length := by
  induction xs with
  | nil => rfl
  | cons x xs ih =>
    cases x <;> simp [split] at * <;> omega

theorem draw_exact (hp cap : Nat) (wounded : hp < cap) (cards : List Bool)
    (reveal : cards.length = cap - hp) :
    hp + (split cards).1 ≤ cap ∧ hp + (split cards).1 + (split cards).2 = cap := by
  have h := count_all cards
  omega

def source (owner user : Nat) (live : Bool) := if live && owner != user then owner else user
theorem no_dead_credit (owner user : Nat) : source owner user false = user := by simp [source]
theorem switched (owner user : Nat) (other : owner ≠ user) : source owner user true = owner := by
  simp [source,other]

end H21462
