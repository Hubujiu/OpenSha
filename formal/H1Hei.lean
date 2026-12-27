namespace H1Hei

def link (selected wasLinked : Bool) := selected || wasLinked
theorem neverToggle (s : Bool) : link s true = true := by simp [link]
theorem untouched (v : Bool) : link false v = v := rfl

inductive Step where
  | thunder (seat : Nat)
  | heal (seat : Nat)

def stack (owner target : Nat) (linked accepted : Bool) : List Step :=
  if linked && accepted && target != owner then [.heal owner, .thunder target] else []

theorem noSelf (o : Nat) (l a : Bool) : stack o o l a = [] := by simp [stack]
theorem decline (o t : Nat) (l : Bool) : stack o t l false = [] := by simp [stack]
theorem requireLink (o t : Nat) (a : Bool) : stack o t false a = [] := by simp [stack]
theorem preparationAfterSelection (o t : Nat) (wasLinked : Bool) (h : t ≠ o) :
    (stack o t (link true wasLinked) true).reverse = [.thunder t, .heal o] := by
  simp [link, stack, h]
end H1Hei
